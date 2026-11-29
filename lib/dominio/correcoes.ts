// Correção e lançamento de um registro (setor × dia) pela Administração (SCRUM-73). Porta de escrita como
// `aplicarOperacao`: recebe o `tx` (Neon na action, PGlite no teste) e não importa o Next.
//
// A correção nunca altera nem apaga os toques: calcula a diferença de cada total (por tipo, medida e, na Montagem,
// operadora) contra o que o dia tem hoje e grava linhas novas em `registro_producao` (`origem = 'rh'`,
// `natureza = 'correcao'` ou `'lancamento'`, `correcao_id`), com o cabeçalho em `correcao_registro` (autor, motivo,
// antes e depois). Horário muda a `jornada`. Pacote corrigido também entra no estoque (`estoque_movimento` entrada,
// positiva ou negativa). Tudo na mesma transação, com `registro_acao` e a versão do setor.
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";

import { type Ator, type Origem, registrarAcao } from "../auditoria/registrar-acao";
import type { Tx } from "../auth/banco";
import { TAGS_ESTOQUE, tagsDoDia } from "../cache/tags";
import { correcaoRegistro, estoqueMovimento, jornada, medida, operadora, registroProducao } from "../db/schema";
import { TIPOS_PERDA_INJ, type TipoPerdaInj } from "./desempenho";
import { jornadaDoDia } from "./jornada";
import type { TipoRegistro } from "./producao";
import { marcarMudanca, travarSetor } from "./setor-estado";
import type { SetorId } from "./tablets";

// ---------------------------------------------------------------------------
// Pedido
// ---------------------------------------------------------------------------

export type TotaisCorrigidos = {
  inj?: { medidaId: number; boas: number; vazios: number; perdas: Record<TipoPerdaInj, number> }[];
  mon?: { medidaId: number; operadoraId: string | null; placas: number }[];
  tes?: { medidaId: number; pacotes: number; placasPorPacote: number; caninho: number; cabecote: number }[];
  /** Montagem sem divisão por operadora: `jornada.operadoras_informadas`. */
  operadoras?: number | null;
};

export type PedidoCorrecao = {
  /** Gerado no aparelho a cada "Salvar": é o id do `correcao_registro` (o mesmo id duas vezes grava uma vez só). */
  id: string;
  setorId: SetorId;
  dia: string;
  motivo: string;
  /** `HH:MM`; os dois em branco = sem horário. */
  inicio: string | null;
  termino: string | null;
  totais: TotaisCorrigidos;
};

export type ContextoCorrecao = { usuarioId: string; agora: Date; hoje: string; origem?: Origem };

export type ErroCorrecao = "motivo_vazio" | "dia_invalido" | "horario_invalido" | "sem_mudanca" | "sem_saldo" | "nao_encontrado";

export type ResultadoCorrecao =
  | { ok: true; tipo: "correcao" | "lancamento"; repetido: boolean; mexeuEmPacotes: boolean; invalidar: string[] }
  | { ok: false; erro: ErroCorrecao };

/** O "antes → depois" gravado na correção: `{ "3 m · boas": 248, inicio: "07:09" }`. */
export type Campos = Record<string, number | string | null>;

/** Uma linha nova (diferença) a gravar. */
export type LinhaCompensatoria = {
  tipo: TipoRegistro;
  medidaId: number;
  operadoraId: string | null;
  quantidade: number;
  placas: number;
  ciclos: number;
  /** "3 m · boas" (para o antes → depois). */
  campo: string;
};

/** Total atual de um tipo no dia (soma de todas as naturezas). */
export type TotalAtual = { tipo: TipoRegistro; medidaId: number; operadoraId: string | null; quantidade: number; placas: number };

const ROTULO_INJ: Record<TipoPerdaInj, string> = {
  inj_perda_can_total: "caninho total",
  inj_perda_cab_meio: "cabeçote meio",
  inj_perda_cab_total: "cabeçote total",
  inj_perda_can_meio: "caninho meio",
};

// ---------------------------------------------------------------------------
// Regra pura: a diferença
// ---------------------------------------------------------------------------

/**
 * As linhas compensatórias que levam os totais atuais aos pedidos. Pura (o teste confere sem banco).
 * `nomeDaMedida(id)` = "3 m"; `nomeDaOperadora(id)` = "Maiara".
 */
export function diferencas(
  setor: SetorId,
  atuais: readonly TotalAtual[],
  pedidos: TotaisCorrigidos,
  nomeDaMedida: (id: number) => string,
  nomeDaOperadora: (id: string | null) => string = () => "",
): { linhas: LinhaCompensatoria[]; antes: Campos; depois: Campos } {
  const linhas: LinhaCompensatoria[] = [];
  const antes: Campos = {};
  const depois: Campos = {};
  const soma = (tipos: readonly TipoRegistro[], medidaId: number, campo: "quantidade" | "placas", operadoraId?: string | null) =>
    atuais
      .filter((a) => tipos.includes(a.tipo) && a.medidaId === medidaId && (operadoraId === undefined || a.operadoraId === operadoraId))
      .reduce((s, a) => s + a[campo], 0);
  const anotar = (campo: string, de: number, para: number) => {
    if (de === para) return false;
    antes[campo] = de;
    depois[campo] = para;
    return true;
  };

  if (setor === "inj") {
    for (const p of pedidos.inj ?? []) {
      const m = nomeDaMedida(p.medidaId);
      const boas = soma(["inj_boa2", "inj_boa1"], p.medidaId, "quantidade");
      if (anotar(`${m} · boas`, boas, p.boas)) {
        const d = p.boas - boas;
        // Boa corrigida entra como "+ Placa" de 2 ciclos (o toque normal da Injetora).
        linhas.push({ tipo: "inj_boa2", medidaId: p.medidaId, operadoraId: null, quantidade: d, placas: d, ciclos: 2 * d, campo: `${m} · boas` });
      }
      const vazios = soma(["inj_vazio"], p.medidaId, "quantidade");
      if (anotar(`${m} · cabeça vazia`, vazios, p.vazios)) {
        const d = p.vazios - vazios;
        linhas.push({ tipo: "inj_vazio", medidaId: p.medidaId, operadoraId: null, quantidade: d, placas: 0, ciclos: d, campo: `${m} · cabeça vazia` });
      }
      for (const t of TIPOS_PERDA_INJ) {
        const atual = soma([t], p.medidaId, "quantidade");
        const novo = p.perdas[t] ?? 0;
        if (anotar(`${m} · ${ROTULO_INJ[t]}`, atual, novo)) {
          const d = novo - atual;
          linhas.push({ tipo: t, medidaId: p.medidaId, operadoraId: null, quantidade: d, placas: 0, ciclos: d, campo: `${m} · ${ROTULO_INJ[t]}` });
        }
      }
    }
  } else if (setor === "mon") {
    for (const p of pedidos.mon ?? []) {
      const m = nomeDaMedida(p.medidaId);
      const quem = p.operadoraId ? `${nomeDaOperadora(p.operadoraId)} · ` : "";
      const atual = soma(["mon_placa"], p.medidaId, "placas", p.operadoraId);
      const campo = `${quem}${m} · montadas`;
      if (anotar(campo, atual, p.placas)) {
        const d = p.placas - atual;
        linhas.push({ tipo: "mon_placa", medidaId: p.medidaId, operadoraId: p.operadoraId, quantidade: d, placas: d, ciclos: 0, campo });
      }
    }
  } else {
    for (const p of pedidos.tes ?? []) {
      const m = nomeDaMedida(p.medidaId);
      const pac = soma(["tes_pacote"], p.medidaId, "quantidade");
      const plac = soma(["tes_pacote"], p.medidaId, "placas");
      const novasPlacas = p.pacotes * p.placasPorPacote;
      const mudouPac = anotar(`${m} · pacotes`, pac, p.pacotes);
      const mudouPlacas = anotar(`${m} · embaladas`, plac, novasPlacas);
      if (mudouPac || mudouPlacas) {
        const dPac = p.pacotes - pac;
        // Mesmo tamanho de pacote: uma linha com a diferença. Tamanho mudou: tira o que havia e põe o novo
        // (a coluna `quantidade` não aceita 0).
        const mesmoTamanho = dPac !== 0 && (pac === 0 || plac === pac * p.placasPorPacote);
        if (mesmoTamanho) {
          linhas.push({ tipo: "tes_pacote", medidaId: p.medidaId, operadoraId: null, quantidade: dPac, placas: novasPlacas - plac, ciclos: 0, campo: `${m} · pacotes` });
        } else {
          if (pac !== 0) linhas.push({ tipo: "tes_pacote", medidaId: p.medidaId, operadoraId: null, quantidade: -pac, placas: -plac, ciclos: 0, campo: `${m} · pacotes` });
          if (p.pacotes !== 0) linhas.push({ tipo: "tes_pacote", medidaId: p.medidaId, operadoraId: null, quantidade: p.pacotes, placas: novasPlacas, ciclos: 0, campo: `${m} · pacotes` });
        }
      }
      for (const [tipo, novo, nome] of [
        ["tes_defeito_caninho", p.caninho, "caninho"],
        ["tes_defeito_cabecote", p.cabecote, "cabeçote"],
      ] as const) {
        const atual = soma([tipo], p.medidaId, "quantidade");
        if (anotar(`${m} · ${nome}`, atual, novo)) {
          linhas.push({ tipo, medidaId: p.medidaId, operadoraId: null, quantidade: novo - atual, placas: 0, ciclos: 0, campo: `${m} · ${nome}` });
        }
      }
    }
  }
  return { linhas, antes, depois };
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** `HH:MM` do dia em São Paulo (a fábrica não tem horário de verão desde 2019). */
export const instanteDoDia = (dia: string, hora: string) => new Date(`${dia}T${hora}:00-03:00`);

const horaDe = (instante: Date | null) =>
  instante
    ? new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(instante)
    : null;

// ---------------------------------------------------------------------------
// Escrita
// ---------------------------------------------------------------------------

/** Aplica a correção (ou o lançamento, num dia sem jornada) dentro de `tx`. */
export async function aplicarCorrecao(tx: Tx, p: PedidoCorrecao, ctx: ContextoCorrecao): Promise<ResultadoCorrecao> {
  const motivo = p.motivo.trim();
  if (!motivo) return { ok: false, erro: "motivo_vazio" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.dia) || p.dia >= ctx.hoje) return { ok: false, erro: "dia_invalido" };
  if ((p.inicio && !HORA.test(p.inicio)) || (p.termino && !HORA.test(p.termino))) return { ok: false, erro: "horario_invalido" };
  if (p.inicio && p.termino && p.termino <= p.inicio) return { ok: false, erro: "horario_invalido" };

  // O mesmo "Salvar" duas vezes (duplo clique, rede): a segunda não grava nada.
  const [ja] = await tx.select({ tipo: correcaoRegistro.tipo }).from(correcaoRegistro).where(eq(correcaoRegistro.id, p.id));
  if (ja) return { ok: true, tipo: ja.tipo === "lancamento" ? "lancamento" : "correcao", repetido: true, mexeuEmPacotes: false, invalidar: [] };

  await travarSetor(tx, p.setorId);
  const ator: Ator = { tipo: "usuario", usuarioId: ctx.usuarioId };

  const medidas = await tx.select({ id: medida.id, comprimentoM: medida.comprimentoM }).from(medida);
  const nomeDaMedida = (id: number) => `${Number(medidas.find((m) => m.id === id)?.comprimentoM ?? id)} m`;
  const ops = p.setorId === "mon" ? await tx.select({ id: operadora.id, nome: operadora.nome }).from(operadora) : [];
  const nomeDaOperadora = (id: string | null) => ops.find((o) => o.id === id)?.nome ?? "Operadora";
  const ids = new Set(medidas.map((m) => m.id));
  const pedidosMedidas = [...(p.totais.inj ?? []), ...(p.totais.mon ?? []), ...(p.totais.tes ?? [])].map((x) => x.medidaId);
  if (pedidosMedidas.some((id) => !ids.has(id))) return { ok: false, erro: "nao_encontrado" };

  const atuais = (
    await tx
      .select({
        tipo: registroProducao.tipo,
        medidaId: registroProducao.medidaId,
        operadoraId: registroProducao.operadoraId,
        quantidade: sql<number>`sum(${registroProducao.quantidade})::int`.mapWith(Number),
        placas: sql<number>`sum(${registroProducao.placas})::int`.mapWith(Number),
      })
      .from(registroProducao)
      .where(and(eq(registroProducao.setorId, p.setorId), eq(registroProducao.dia, p.dia)))
      .groupBy(registroProducao.tipo, registroProducao.medidaId, registroProducao.operadoraId)
  ).map((a) => ({ ...a, tipo: a.tipo as TipoRegistro, medidaId: Number(a.medidaId) }));

  const { linhas, antes, depois } = diferencas(p.setorId, atuais, p.totais, nomeDaMedida, nomeDaOperadora);

  const existente = await jornadaDoDia(tx, p.setorId, p.dia);
  const tipo: "correcao" | "lancamento" = existente ? "correcao" : "lancamento";
  const inicio = p.inicio ? instanteDoDia(p.dia, p.inicio) : null;
  const termino = p.termino ? instanteDoDia(p.dia, p.termino) : null;
  const semHorario = !inicio || !termino;
  const horaAntes = { inicio: horaDe(existente?.abertaEm ?? null), termino: horaDe(existente?.fechadaEm ?? null) };
  const mudouHorario =
    !existente ||
    (existente.semHorario ? null : horaAntes.inicio) !== p.inicio ||
    (existente.semHorario ? null : horaAntes.termino) !== p.termino;
  const operadorasNovas = p.setorId === "mon" && p.totais.operadoras !== undefined ? p.totais.operadoras : undefined;
  const mudouOperadoras = operadorasNovas !== undefined && (existente?.operadorasInformadas ?? null) !== operadorasNovas;
  if (existente && !linhas.length && !mudouHorario && !mudouOperadoras) return { ok: false, erro: "sem_mudanca" };
  if (!existente && !linhas.length) return { ok: false, erro: "sem_mudanca" };

  // Estoque: tirar pacote não pode deixar o físico da medida negativo.
  const pacotesPorMedida = new Map<number, number>();
  for (const l of linhas.filter((x) => x.tipo === "tes_pacote")) {
    pacotesPorMedida.set(l.medidaId, (pacotesPorMedida.get(l.medidaId) ?? 0) + l.quantidade);
  }
  for (const [medidaId, delta] of pacotesPorMedida) {
    if (delta >= 0) continue;
    const [{ n }] = await tx
      .select({ n: sql<number>`coalesce(sum(${estoqueMovimento.pacotes}), 0)::int`.mapWith(Number) })
      .from(estoqueMovimento)
      .where(eq(estoqueMovimento.medidaId, medidaId));
    if (n + delta < 0) return { ok: false, erro: "sem_saldo" };
  }

  // A jornada: criada no lançamento (origem rh); na correção, só o horário e as operadoras informadas.
  let jornadaId: string;
  if (!existente) {
    const [j] = await tx
      .insert(jornada)
      .values({
        setorId: p.setorId,
        dia: p.dia,
        abertaEm: inicio,
        // Dia passado lançado já nasce fechado: no término informado, senão na hora do lançamento.
        fechadaEm: termino ?? ctx.agora,
        fechamento: "rh",
        fechadaPorUsuarioId: ctx.usuarioId,
        origem: "rh",
        semHorario,
        operadorasInformadas: operadorasNovas ?? null,
      })
      .returning({ id: jornada.id });
    jornadaId = j.id;
  } else {
    jornadaId = existente.id;
    if (mudouHorario || mudouOperadoras) {
      await tx
        .update(jornada)
        .set({
          ...(mudouHorario
            ? semHorario
              ? { semHorario: true }
              : { abertaEm: inicio, fechadaEm: termino, fechamento: existente.fechamento ?? "rh", semHorario: false }
            : {}),
          ...(mudouOperadoras ? { operadorasInformadas: operadorasNovas } : {}),
        })
        .where(eq(jornada.id, existente.id));
    }
  }
  if (mudouHorario) {
    antes.inicio = horaAntes.inicio;
    antes.termino = horaAntes.termino;
    depois.inicio = p.inicio;
    depois.termino = p.termino;
  }
  if (mudouOperadoras) {
    antes.operadoras = existente?.operadorasInformadas ?? null;
    depois.operadoras = operadorasNovas ?? null;
  }

  await tx.insert(correcaoRegistro).values({
    id: p.id,
    tipo,
    setorId: p.setorId,
    dia: p.dia,
    jornadaId,
    usuarioId: ctx.usuarioId,
    motivo,
    antes,
    depois,
  });

  const quando = termino ?? ctx.agora;
  for (const l of linhas) {
    const id = randomUUID();
    await tx.insert(registroProducao).values({
      id,
      setorId: p.setorId,
      dia: p.dia,
      jornadaId,
      tipo: l.tipo,
      natureza: tipo,
      quantidade: l.quantidade,
      placas: l.placas,
      ciclos: l.ciclos,
      medidaId: l.medidaId,
      operadoraId: l.operadoraId,
      origem: "rh",
      usuarioId: ctx.usuarioId,
      correcaoId: p.id,
      ocorridoEm: quando,
      recebidoEm: ctx.agora,
    });
    if (l.tipo === "tes_pacote") {
      await tx.insert(estoqueMovimento).values({
        tipo: "entrada",
        medidaId: l.medidaId,
        pacotes: l.quantidade,
        placas: l.placas,
        registroId: id,
        usuarioId: ctx.usuarioId,
        motivo,
        ocorridoEm: quando,
      });
    }
  }

  await registrarAcao(tx, {
    acao: tipo === "lancamento" ? "dia.lancado" : "registro.corrigido",
    ator,
    entidade: "correcao_registro",
    entidadeId: p.id,
    antes: { setor_id: p.setorId, dia: p.dia, ...antes },
    depois: { setor_id: p.setorId, dia: p.dia, motivo, ...depois },
    origem: ctx.origem,
  });
  await marcarMudanca(tx, p.setorId, { agora: ctx.agora });

  const mexeuEmPacotes = pacotesPorMedida.size > 0;
  return {
    ok: true,
    tipo,
    repetido: false,
    mexeuEmPacotes,
    invalidar: [...tagsDoDia(p.setorId, p.dia), ...(mexeuEmPacotes ? TAGS_ESTOQUE : [])],
  };
}

/** "Marcar como revisado": tira o alerta do dia fechado com zero, sem mudar números. */
export async function marcarRevisado(
  tx: Tx,
  a: { setorId: SetorId; dia: string },
  ctx: ContextoCorrecao,
): Promise<{ ok: true; invalidar: string[] } | { ok: false; erro: "nao_encontrado" | "nada_a_revisar" }> {
  const j = await jornadaDoDia(tx, a.setorId, a.dia);
  if (!j) return { ok: false, erro: "nao_encontrado" };
  if (!j.fechadaComZero || j.revisadaEm) return { ok: false, erro: "nada_a_revisar" };
  await tx.update(jornada).set({ revisadaEm: ctx.agora, revisadaPor: ctx.usuarioId }).where(eq(jornada.id, j.id));
  await registrarAcao(tx, {
    acao: "jornada.revisada",
    ator: { tipo: "usuario", usuarioId: ctx.usuarioId },
    entidade: "jornada",
    entidadeId: j.id,
    antes: { setor_id: a.setorId, dia: a.dia, revisada_em: null },
    depois: { setor_id: a.setorId, dia: a.dia, revisada_em: ctx.agora.toISOString() },
    origem: ctx.origem,
  });
  return { ok: true, invalidar: tagsDoDia(a.setorId, a.dia) };
}
