// Escrita das metas (SCRUM-51): `salvarMetasNoBanco` grava dias úteis, meta por setor e "Meta por tamanho" numa
// só transação, com `registro_acao` (valor anterior e novo) e a versão dos setores subida para o tablet ler a meta
// nova na próxima consulta. Recebe o `tx` e o autor já conferido (`exigirRH` fica na action). Sem `next/*`: os
// testes rodam no PGlite. Linha antiga de `meta_setor` nunca é alterada; só a de hoje é trocada.
import { and, desc, eq, lte } from "drizzle-orm";

import type { Tx } from "../auth/banco";
import { diferenca } from "../auditoria/limpar";
import { registrarAcao, type Origem } from "../auditoria/registrar-acao";
import { calendarioMes, medida, metaMedida, metaSetor } from "../db/schema";
import type { EntradaSalvarMetas } from "../validacao/metas";
import { anoMesEm, diasUteisDoMes } from "./calendario";
import { META_DO_DIA_PADRAO } from "./metas";
import { marcarMudanca, travarSetor } from "./setor-estado";
import type { SetorId } from "./tablets";
import { diaDe, diasUteisDecorridos } from "./tempo";

export type AutorRH = { usuarioId: string; origem?: Origem };
export type ErroSalvarMetas = "dias_uteis_invalidos" | "medida_invalida";

const SETORES: readonly SetorId[] = ["inj", "mon", "tes"];

/** Dias úteis do mês: a linha de `calendario_mes`; mês sem linha é criado com segunda a sexta (o RH acerta feriado). */
export async function diasUteisDoMesNoBanco(tx: Tx, ano: number, mes: number): Promise<number> {
  const [linha] = await tx
    .select({ diasUteis: calendarioMes.diasUteis })
    .from(calendarioMes)
    .where(and(eq(calendarioMes.ano, ano), eq(calendarioMes.mes, mes)));
  if (linha) return Number(linha.diasUteis);
  const sugerido = diasUteisDoMes(ano, mes);
  await tx.insert(calendarioMes).values({ ano, mes, diasUteis: sugerido }).onConflictDoNothing();
  return sugerido;
}

/** Meta do setor que vale em `dia`: a linha com maior `vigente_de` ≤ dia (sem linha, 270). */
async function metaDoSetorEm(tx: Tx, setorId: SetorId, dia: string): Promise<{ placasDia: number; vigenteDe: string | null }> {
  const [linha] = await tx
    .select({ placasDia: metaSetor.placasDia, vigenteDe: metaSetor.vigenteDe })
    .from(metaSetor)
    .where(and(eq(metaSetor.setorId, setorId), lte(metaSetor.vigenteDe, dia)))
    .orderBy(desc(metaSetor.vigenteDe))
    .limit(1);
  return linha
    ? { placasDia: Number(linha.placasDia), vigenteDe: String(linha.vigenteDe) }
    : { placasDia: META_DO_DIA_PADRAO, vigenteDe: null };
}

export async function salvarMetasNoBanco(
  tx: Tx,
  dados: EntradaSalvarMetas,
  autor: AutorRH,
  agora: Date = new Date(),
): Promise<{ ok: true; tags: string[] } | { ok: false; erro: ErroSalvarMetas }> {
  const hoje = diaDe(agora);
  const { ano, mes } = anoMesEm(agora);
  const ator = { tipo: "usuario", usuarioId: autor.usuarioId } as const;

  // Dias úteis: de "dias passados + 1" até 31.
  const decorridos = diasUteisDecorridos(ano, mes, hoje);
  if (dados.diasUteis < Math.min(31, decorridos + 1) || dados.diasUteis > 31) {
    return { ok: false, erro: "dias_uteis_invalidos" };
  }
  const medidas = await tx.select({ id: medida.id }).from(medida);
  const idsDeMedida = new Set(medidas.map((m) => String(m.id)));
  if (Object.keys(dados.porMedida).some((id) => !idsDeMedida.has(id))) return { ok: false, erro: "medida_invalida" };

  const antesDias = await diasUteisDoMesNoBanco(tx, ano, mes);
  if (antesDias !== dados.diasUteis) {
    await tx
      .update(calendarioMes)
      .set({ diasUteis: dados.diasUteis, atualizadoPor: autor.usuarioId, atualizadoEm: agora })
      .where(and(eq(calendarioMes.ano, ano), eq(calendarioMes.mes, mes)));
    await registrarAcao(tx, {
      acao: "dias_uteis.alterados",
      ator,
      entidade: "calendario_mes",
      entidadeId: `${ano}-${String(mes).padStart(2, "0")}`,
      ...diferenca({ diasUteis: antesDias }, { diasUteis: dados.diasUteis }),
      origem: autor.origem,
    });
  }

  // Meta por setor: linha nova com `vigente_de = hoje`; no mesmo dia, a linha de hoje é trocada.
  for (const setorId of SETORES) {
    const novo = dados.porSetor[setorId];
    if (novo === undefined) continue;
    const vigente = await metaDoSetorEm(tx, setorId, hoje);
    if (vigente.placasDia === novo && vigente.vigenteDe !== null) continue;
    await travarSetor(tx, setorId);
    await tx
      .insert(metaSetor)
      .values({ setorId, placasDia: novo, vigenteDe: hoje, criadoPor: autor.usuarioId, criadoEm: agora })
      .onConflictDoUpdate({
        target: [metaSetor.setorId, metaSetor.vigenteDe],
        set: { placasDia: novo, criadoPor: autor.usuarioId, criadoEm: agora },
      });
    await registrarAcao(tx, {
      acao: "meta.alterada",
      ator,
      entidade: "meta_setor",
      entidadeId: setorId,
      antes: { placasDia: vigente.placasDia },
      depois: { placasDia: novo },
      origem: autor.origem,
    });
    await marcarMudanca(tx, setorId, { agora });
  }

  // "Meta por tamanho": guardada, fora das contas. Vazio = sem meta (linha com nulo).
  for (const [id, novo] of Object.entries(dados.porMedida)) {
    const medidaId = Number(id);
    const [vigente] = await tx
      .select({ placasDia: metaMedida.placasDia })
      .from(metaMedida)
      .where(and(eq(metaMedida.medidaId, medidaId), lte(metaMedida.vigenteDe, hoje)))
      .orderBy(desc(metaMedida.vigenteDe))
      .limit(1);
    const atual = vigente?.placasDia === undefined || vigente.placasDia === null ? null : Number(vigente.placasDia);
    if (atual === novo) continue;
    await tx
      .insert(metaMedida)
      .values({ medidaId, placasDia: novo, vigenteDe: hoje, criadoPor: autor.usuarioId, criadoEm: agora })
      .onConflictDoUpdate({
        target: [metaMedida.medidaId, metaMedida.vigenteDe],
        set: { placasDia: novo, criadoPor: autor.usuarioId, criadoEm: agora },
      });
    await registrarAcao(tx, {
      acao: "meta.alterada",
      ator,
      entidade: "meta_medida",
      entidadeId: String(medidaId),
      antes: { placasDia: atual },
      depois: { placasDia: novo },
      origem: autor.origem,
    });
  }

  // Meta e dias úteis entram em todas as leituras: `config:metas` e o mês de cada setor.
  const mesTag = hoje.slice(0, 7);
  return { ok: true, tags: ["config:metas", ...SETORES.map((s) => `mes:${s}:${mesTag}`)] };
}
