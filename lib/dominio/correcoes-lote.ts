// Correção de um lote (Injetora) ou pacote (Teste) pelo RH ou pela Administração, a partir do histórico do setor.
// Mesma regra da correção do dia (SCRUM-73, `diferencas`), só que contra os totais do lote: nunca altera nem apaga
// os toques; grava linhas novas em `registro_producao` (`origem = 'rh'`, `natureza = 'correcao'`, `correcao_id`,
// com o `lote_id`), o cabeçalho em `correcao_registro` e, com pacote, a entrada no estoque. Porta de escrita: recebe
// o `tx` (Neon na action, PGlite no teste) e não importa o Next.
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";

import { type Ator, registrarAcao } from "../auditoria/registrar-acao";
import type { Tx } from "../auth/banco";
import { TAGS_ESTOQUE, tagsDoDia } from "../cache/tags";
import { correcaoRegistro, estoqueMovimento, lote, medida, registroProducao } from "../db/schema";
import { type ContextoCorrecao, diferencas, type ErroCorrecao, type TotaisCorrigidos } from "./correcoes-regras";
import { realocarReservas, travarEstoque } from "./estoque-escrita";
import type { TipoRegistro } from "./producao";
import { marcarMudanca, travarSetor } from "./setor-estado";
import type { SetorId } from "./tablets";

export type PedidoCorrecaoLote = {
  /** Gerado no aparelho a cada "Salvar" (idempotência): o id do `correcao_registro`. */
  id: string;
  loteId: string;
  motivo: string;
  /** Os totais pedidos de cada medida do lote, no formato da correção do dia (`inj` ou `tes`). */
  totais: Pick<TotaisCorrigidos, "inj" | "tes">;
};

export type ResultadoCorrecaoLote =
  | { ok: true; repetido: boolean; setorId: SetorId; dia: string; invalidar: string[] }
  | { ok: false; erro: ErroCorrecao };

export async function aplicarCorrecaoDoLote(
  tx: Tx,
  p: PedidoCorrecaoLote,
  ctx: ContextoCorrecao,
): Promise<ResultadoCorrecaoLote> {
  const motivo = p.motivo.trim();
  if (!motivo) return { ok: false, erro: "motivo_vazio" };

  const [l] = await tx.select().from(lote).where(eq(lote.id, p.loteId));
  if (!l) return { ok: false, erro: "nao_encontrado" };
  const setorId = l.setorId as SetorId;
  if (setorId !== "inj" && setorId !== "tes") return { ok: false, erro: "nao_encontrado" };
  if (l.dia > ctx.hoje) return { ok: false, erro: "dia_invalido" };

  await travarSetor(tx, setorId);
  // O mesmo "Salvar" duas vezes (duplo clique, rede): a segunda não grava nada.
  const [ja] = await tx.select({ id: correcaoRegistro.id }).from(correcaoRegistro).where(eq(correcaoRegistro.id, p.id));
  if (ja) return { ok: true, repetido: true, setorId, dia: l.dia, invalidar: [] };

  const medidas = await tx.select({ id: medida.id, comprimentoM: medida.comprimentoM }).from(medida);
  const ids = new Set(medidas.map((m) => m.id));
  const pedidos = setorId === "inj" ? (p.totais.inj ?? []) : (p.totais.tes ?? []);
  if (pedidos.some((x) => !ids.has(x.medidaId))) return { ok: false, erro: "nao_encontrado" };
  const nomeDaMedida = (id: number) =>
    `Lote ${l.sequencia} · ${Number(medidas.find((m) => m.id === id)?.comprimentoM ?? id)} m`;

  const atuais = (
    await tx
      .select({
        tipo: registroProducao.tipo,
        medidaId: registroProducao.medidaId,
        quantidade: sql<number>`sum(${registroProducao.quantidade})::int`.mapWith(Number),
        placas: sql<number>`sum(${registroProducao.placas})::int`.mapWith(Number),
      })
      .from(registroProducao)
      .where(eq(registroProducao.loteId, l.id))
      .groupBy(registroProducao.tipo, registroProducao.medidaId)
  ).map((a) => ({ ...a, tipo: a.tipo as TipoRegistro, medidaId: Number(a.medidaId), operadoraId: null }));

  const totais: TotaisCorrigidos = setorId === "inj" ? { inj: p.totais.inj ?? [] } : { tes: p.totais.tes ?? [] };
  const { linhas, antes, depois } = diferencas(setorId, atuais, totais, nomeDaMedida);
  if (!linhas.length) return { ok: false, erro: "sem_mudanca" };

  // Tirar pacote não pode deixar o estoque físico da medida negativo (mesma trava das outras escritas do estoque).
  const pacotesPorMedida = new Map<number, number>();
  for (const x of linhas.filter((y) => y.tipo === "tes_pacote")) {
    pacotesPorMedida.set(x.medidaId, (pacotesPorMedida.get(x.medidaId) ?? 0) + x.quantidade);
  }
  if (pacotesPorMedida.size) await travarEstoque(tx, [...pacotesPorMedida.keys()]);
  for (const [medidaId, delta] of pacotesPorMedida) {
    if (delta >= 0) continue;
    const [{ n }] = await tx
      .select({ n: sql<number>`coalesce(sum(${estoqueMovimento.pacotes}), 0)::int`.mapWith(Number) })
      .from(estoqueMovimento)
      .where(eq(estoqueMovimento.medidaId, medidaId));
    if (n + delta < 0) return { ok: false, erro: "sem_saldo" };
  }

  await tx.insert(correcaoRegistro).values({
    id: p.id,
    tipo: "correcao",
    setorId,
    dia: l.dia,
    jornadaId: l.jornadaId,
    usuarioId: ctx.usuarioId,
    motivo,
    antes: { lote_id: l.id, ...antes },
    depois: { lote_id: l.id, ...depois },
  });

  // A linha cai dentro da janela do lote: na hora do fechamento, ou agora com o lote aberto.
  const quando = l.fechadoEm ?? ctx.agora;
  for (const x of linhas) {
    const id = randomUUID();
    await tx.insert(registroProducao).values({
      id,
      setorId,
      dia: l.dia,
      jornadaId: l.jornadaId,
      loteId: l.id,
      tipo: x.tipo,
      natureza: "correcao",
      quantidade: x.quantidade,
      placas: x.placas,
      ciclos: x.ciclos,
      medidaId: x.medidaId,
      origem: "rh",
      usuarioId: ctx.usuarioId,
      correcaoId: p.id,
      ocorridoEm: quando,
      recebidoEm: ctx.agora,
    });
    if (x.tipo === "tes_pacote") {
      await tx.insert(estoqueMovimento).values({
        tipo: "entrada",
        medidaId: x.medidaId,
        pacotes: x.quantidade,
        placas: x.placas,
        registroId: id,
        usuarioId: ctx.usuarioId,
        motivo,
        ocorridoEm: quando,
      });
    }
  }

  const ator: Ator = { tipo: "usuario", usuarioId: ctx.usuarioId };
  await registrarAcao(tx, {
    acao: "registro.corrigido",
    ator,
    entidade: "correcao_registro",
    entidadeId: p.id,
    antes: { setor_id: setorId, dia: l.dia, lote_id: l.id, ...antes },
    depois: { setor_id: setorId, dia: l.dia, lote_id: l.id, motivo, ...depois },
    origem: ctx.origem,
  });
  for (const medidaId of [...pacotesPorMedida.keys()].toSorted((a, b) => a - b)) {
    await realocarReservas(tx, medidaId, { agora: ctx.agora, usuarioId: ctx.usuarioId });
  }
  await marcarMudanca(tx, setorId, { agora: ctx.agora });

  return {
    ok: true,
    repetido: false,
    setorId,
    dia: l.dia,
    invalidar: [...tagsDoDia(setorId, l.dia), ...(pacotesPorMedida.size ? TAGS_ESTOQUE : [])],
  };
}
