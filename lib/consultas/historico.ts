// Histórico de um setor por dia (SCRUM-62): a leitura única que os três históricos, o CSV e, depois, o Desempenho do
// RH (SCRUM-69) usam. Só de servidor. Não confere tablet nem sessão: quem chama (página, rota) é que confere.
//
// Cache (síntese de dados §3.4): os dias anteriores a hoje são lidos de uma vez numa função `use cache`
// (`cacheLife('days')`), marcada com a tag `dia:<setor>:<dia>` de cada dia do trecho; o sync (registro atrasado,
// SCRUM-38), o fechamento do dia e a correção do RH invalidam a tag do dia e a próxima leitura já busca de novo.
// Hoje nunca entra em cache: é lido ao vivo e juntado na resposta. A função em cache não lê `cookies()`: setor e
// datas entram como argumento; a medida é aplicada depois (a mesma entrada serve todas as medidas).
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { tagDoDia } from "../cache/tags";
import { dbLeitura } from "../db/cliente";
import {
  correcaoRegistro,
  jornada,
  lote,
  medida,
  mesa,
  metaSetor,
  operadora,
  pausa,
  registroProducao,
  tablet,
  vMontagemDia,
  vProducaoDia,
} from "../db/schema";
import {
  type DadosDoHistorico,
  diasEntre,
  type HistoricoDoSetor,
  montarHistorico,
  type Periodo,
  resolverPeriodo,
  somarDias,
} from "../dominio/historico";
import type { TipoRegistro } from "../dominio/producao";
import type { SetorId } from "../dominio/tablets";
import { diaDe } from "../dominio/tempo";
import type { Leitor } from "./agora";

/** As linhas do trecho, sem o "agora" e o "hoje" (que entram na montagem). */
export type LinhasDoHistorico = Omit<DadosDoHistorico, "hoje" | "agora">;

const iso = (v: Date | string | null | undefined): string | null =>
  v === null || v === undefined ? null : new Date(v).toISOString();

/** Lê do banco tudo o que o histórico precisa de `de` a `ate` (inclusive). Sem cache: os testes chamam esta. */
export async function lerDadosDoHistorico(setorId: SetorId, de: string, ate: string, db: Leitor): Promise<LinhasDoHistorico> {
  const [producao, jornadas, pausas, origens, montagem, medidas, metas, corrigidos, lotes] = await Promise.all([
    db
      .select({
        dia: vProducaoDia.dia,
        medidaId: vProducaoDia.medidaId,
        tipo: vProducaoDia.tipo,
        quantidade: vProducaoDia.quantidade,
        placas: vProducaoDia.placas,
        ciclos: vProducaoDia.ciclos,
        primeiroEm: vProducaoDia.primeiroEm,
        ultimoEm: vProducaoDia.ultimoEm,
      })
      .from(vProducaoDia)
      .where(and(eq(vProducaoDia.setorId, setorId), gte(vProducaoDia.dia, de), lte(vProducaoDia.dia, ate))),
    db
      .select({
        dia: jornada.dia,
        abertaEm: jornada.abertaEm,
        fechadaEm: jornada.fechadaEm,
        fechadaComZero: jornada.fechadaComZero,
        revisadaEm: jornada.revisadaEm,
        origem: jornada.origem,
        semHorario: jornada.semHorario,
        operadorasInformadas: jornada.operadorasInformadas,
        tabletNome: tablet.nome,
      })
      .from(jornada)
      .leftJoin(tablet, eq(tablet.id, jornada.fechadaPorTabletId))
      .where(and(eq(jornada.setorId, setorId), gte(jornada.dia, de), lte(jornada.dia, ate))),
    db
      .select({ dia: pausa.dia, inicio: pausa.inicio, fim: pausa.fim, planejada: pausa.planejada })
      .from(pausa)
      .where(and(eq(pausa.setorId, setorId), gte(pausa.dia, de), lte(pausa.dia, ate))),
    db
      .select({ dia: registroProducao.dia, origem: registroProducao.origem, tabletNome: tablet.nome })
      .from(registroProducao)
      .leftJoin(tablet, eq(tablet.id, registroProducao.tabletId))
      .where(and(eq(registroProducao.setorId, setorId), gte(registroProducao.dia, de), lte(registroProducao.dia, ate)))
      .groupBy(registroProducao.dia, registroProducao.origem, tablet.nome),
    setorId === "mon"
      ? db
          .select({
            dia: vMontagemDia.dia,
            operadoraId: vMontagemDia.operadoraId,
            operadoraNome: operadora.nome,
            mesaNumero: mesa.numero,
            medidaId: vMontagemDia.medidaId,
            placas: vMontagemDia.placas,
          })
          .from(vMontagemDia)
          .leftJoin(operadora, eq(operadora.id, vMontagemDia.operadoraId))
          .leftJoin(mesa, eq(mesa.id, vMontagemDia.mesaId))
          .where(and(gte(vMontagemDia.dia, de), lte(vMontagemDia.dia, ate)))
      : Promise.resolve([]),
    db
      .select({
        id: medida.id,
        comprimentoM: medida.comprimentoM,
        areaM2: medida.areaM2,
        ordem: medida.ordem,
        ativa: medida.ativa,
      })
      .from(medida)
      .orderBy(medida.ordem),
    db
      .select({ setorId: metaSetor.setorId, placasDia: metaSetor.placasDia, vigenteDe: metaSetor.vigenteDe })
      .from(metaSetor)
      .where(and(eq(metaSetor.setorId, setorId), lte(metaSetor.vigenteDe, ate))),
    db
      .select({ dia: correcaoRegistro.dia })
      .from(correcaoRegistro)
      .where(and(eq(correcaoRegistro.setorId, setorId), gte(correcaoRegistro.dia, de), lte(correcaoRegistro.dia, ate)))
      .groupBy(correcaoRegistro.dia),
    setorId === "mon"
      ? Promise.resolve([])
      : db
          .select({
            dia: lote.dia,
            loteId: lote.id,
            sequencia: lote.sequencia,
            abertoEm: lote.abertoEm,
            fechadoEm: lote.fechadoEm,
            motivo: lote.motivoFechamento,
            medidaId: registroProducao.medidaId,
            tipo: registroProducao.tipo,
            quantidade: sql<number>`coalesce(sum(${registroProducao.quantidade}), 0)::int`.mapWith(Number),
            placas: sql<number>`coalesce(sum(${registroProducao.placas}), 0)::int`.mapWith(Number),
          })
          .from(lote)
          .leftJoin(registroProducao, eq(registroProducao.loteId, lote.id))
          .where(and(eq(lote.setorId, setorId), gte(lote.dia, de), lte(lote.dia, ate)))
          .groupBy(
            lote.dia,
            lote.id,
            lote.sequencia,
            lote.abertoEm,
            lote.fechadoEm,
            lote.motivoFechamento,
            registroProducao.medidaId,
            registroProducao.tipo,
          ),
  ]);

  return {
    setorId,
    de,
    ate,
    medidas: medidas.map((m) => ({ ...m, comprimentoM: Number(m.comprimentoM), areaM2: Number(m.areaM2) })),
    producao: producao.map((l) => ({
      dia: String(l.dia),
      medidaId: Number(l.medidaId),
      tipo: l.tipo as TipoRegistro,
      quantidade: Number(l.quantidade),
      placas: Number(l.placas),
      ciclos: Number(l.ciclos),
      primeiroEm: iso(l.primeiroEm)!,
      ultimoEm: iso(l.ultimoEm)!,
    })),
    jornadas: jornadas.map((j) => ({
      ...j,
      dia: String(j.dia),
      abertaEm: iso(j.abertaEm),
      fechadaEm: iso(j.fechadaEm),
      revisadaEm: iso(j.revisadaEm),
      tabletNome: j.tabletNome ?? null,
    })),
    pausas: pausas.map((p) => ({ dia: String(p.dia), inicio: iso(p.inicio)!, fim: iso(p.fim), planejada: p.planejada })),
    origens: origens.map((o) => ({ dia: String(o.dia), origem: o.origem, tabletNome: o.tabletNome ?? null })),
    montagem: montagem.map((l) => ({
      dia: String(l.dia),
      operadoraId: l.operadoraId,
      operadoraNome: l.operadoraNome ?? null,
      mesaNumero: l.mesaNumero ?? null,
      medidaId: Number(l.medidaId),
      placas: Number(l.placas),
    })),
    metas: metas.map((m) => ({ ...m, vigenteDe: String(m.vigenteDe) })),
    corrigidos: corrigidos.map((c) => String(c.dia)),
    lotes: lotes.map((l) => ({
      dia: String(l.dia),
      loteId: l.loteId,
      sequencia: Number(l.sequencia),
      abertoEm: iso(l.abertoEm)!,
      fechadoEm: iso(l.fechadoEm),
      motivo: l.motivo ?? null,
      medidaId: l.medidaId === null ? null : Number(l.medidaId),
      tipo: (l.tipo as TipoRegistro | null) ?? null,
      quantidade: Number(l.quantidade),
      placas: Number(l.placas),
    })),
  };
}

/** Tags de um trecho de dias fechados: `dia:<setor>:<dia>` de cada dia (no máximo 31, abaixo do limite de 128). */
export function tagsDoTrecho(setorId: SetorId, de: string, ate: string): string[] {
  return [...diasEntre(de, ate).map((d) => tagDoDia(setorId, d)), "config:metas", "config:medidas"];
}

/**
 * Os dias anteriores a hoje, em cache por dias. A entrada leva a tag de cada dia do trecho: um registro atrasado
 * ou uma correção num dia invalida a entrada, e a próxima leitura busca de novo.
 */
export async function dadosFechadosEmCache(setorId: SetorId, de: string, ate: string): Promise<LinhasDoHistorico> {
  "use cache";
  cacheLife("days");
  cacheTag(...tagsDoTrecho(setorId, de, ate));
  return lerDadosDoHistorico(setorId, de, ate, dbLeitura());
}

export type OpcoesHistorico = {
  agora?: Date;
  /** Leitura ao vivo (hoje). Os testes passam o PGlite. */
  db?: Leitor;
  /** Leitura dos dias fechados (padrão: `dadosFechadosEmCache`). */
  lerFechados?: (setorId: SetorId, de: string, ate: string) => Promise<LinhasDoHistorico>;
};

const juntar = (a: LinhasDoHistorico, b: LinhasDoHistorico): LinhasDoHistorico => ({
  setorId: a.setorId,
  de: a.de < b.de ? a.de : b.de,
  ate: a.ate > b.ate ? a.ate : b.ate,
  medidas: b.medidas.length ? b.medidas : a.medidas,
  producao: [...a.producao, ...b.producao],
  jornadas: [...a.jornadas, ...b.jornadas],
  pausas: [...a.pausas, ...b.pausas],
  origens: [...a.origens, ...b.origens],
  corrigidos: [...(a.corrigidos ?? []), ...(b.corrigidos ?? [])],
  lotes: [...(a.lotes ?? []), ...(b.lotes ?? [])],
  montagem: [...a.montagem, ...b.montagem],
  metas: [...new Map([...a.metas, ...b.metas].map((m) => [m.vigenteDe, m])).values()],
});

/**
 * Produção por dia do setor de `de` a `ate` (inclusive): só os dias com registro (e o fechado com zero), mais recente
 * primeiro, e o resumo do período. `medida` em metros (`null` = todas). Hoje ao vivo; os dias anteriores em cache.
 */
export async function historicoDoSetor(
  setorId: SetorId,
  de: string,
  ate: string,
  medida: number | null = null,
  { agora = new Date(), db, lerFechados = dadosFechadosEmCache }: OpcoesHistorico = {},
): Promise<HistoricoDoSetor> {
  const hoje = diaDe(agora);
  const ontem = somarDias(hoje, -1);
  const ateFechado = ate < hoje ? ate : ontem;
  const leituras: Promise<LinhasDoHistorico>[] = [];
  if (de <= ateFechado) leituras.push(lerFechados(setorId, de, ateFechado));
  if (de <= hoje && hoje <= ate) leituras.push(lerDadosDoHistorico(setorId, hoje, hoje, db ?? dbLeitura()));
  const partes = await Promise.all(leituras);
  const vazio: LinhasDoHistorico = {
    setorId, de, ate, medidas: [], producao: [], jornadas: [], pausas: [], origens: [], montagem: [], metas: [],
  };
  const linhas = partes.reduce(juntar, vazio);
  return montarHistorico({ ...linhas, de, ate, hoje, agora: agora.toISOString() }, medida);
}

/** O mesmo, com o período da tela (`hoje`, `7d`, `30d`, `mes`) resolvido no fuso da fábrica. */
export async function historicoDoPeriodo(
  setorId: SetorId,
  periodo: Periodo,
  medida: number | null = null,
  opcoes: OpcoesHistorico = {},
): Promise<HistoricoDoSetor> {
  const agora = opcoes.agora ?? new Date();
  const { de, ate } = resolverPeriodo(periodo, diaDe(agora));
  return historicoDoSetor(setorId, de, ate, medida, { ...opcoes, agora });
}
