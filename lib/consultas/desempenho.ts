// RH · Desempenho (SCRUM-69): as leituras do período e o registro de um setor num dia. Só de servidor.
// Não confere sessão: quem chama (página, rota) é que confere (`paginaExigeRH`/`exigirRH`).
//
// Montada em cima de `historicoDoSetor` (SCRUM-62): os dias vêm da mesma leitura e da mesma `montarHistorico`, então a
// célula da matriz e a linha do histórico mostram o mesmo número. Por cima, os extras (pausas por categoria, pacotes
// por tamanho, perdas por tipo) e a configuração (metas, dias úteis); a montagem é pura (lib/dominio/desempenho.ts).
//
// Cache (síntese de dados §3.4): `desempenho` em `'use cache'` + `cacheLife('hours')` com a tag `mes:<setor>:<mes>` de
// cada setor e mês do trecho; registro atrasado, correção, lançamento (tags `dia:` e `mes:`), meta ou dias úteis
// (`config:metas`) invalidam. `registroDoDia` em cache com `dia:<setor>:<dia>`. As funções em cache não leem
// `cookies()`: período e datas entram como argumento. O dia de hoje nunca entra (trechos até ontem).
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { tagDoDia, tagDoMes } from "../cache/tags";
import { dbLeitura } from "../db/cliente";
import {
  calendarioMes,
  correcaoRegistro,
  medida,
  metaSetor,
  operadora,
  pausa,
  pausaCategoria,
  registroProducao,
  usuario,
  vMontagemDia,
  vProducaoDia,
} from "../db/schema";
import {
  type ConfigDoDesempenho,
  type CorrecaoLida,
  type Desempenho,
  type ExtrasDoDesempenho,
  type LinhaOperadoraDoDia,
  mesesDoTrecho,
  montarDesempenho,
  montarRegistro,
  type PeriodoComGrade,
  type RegistroDoDia,
  SETORES,
  TIPOS_PERDA_INJ,
  trechoDeLeitura,
} from "../dominio/desempenho";
import { montarHistorico } from "../dominio/historico";
import { minutosDaPausa } from "../dominio/pausas-resumo";
import type { TipoRegistro } from "../dominio/producao";
import type { SetorId } from "../dominio/tablets";
import { diaDe } from "../dominio/tempo";
import type { Leitor } from "./agora";
import { historicoDoSetor, lerDadosDoHistorico, type LinhasDoHistorico } from "./historico";


/**
 * Pausas não planejadas, pacotes por tamanho e perdas da Injetora por tipo, de `de` a `ate`. As pausas são as mesmas
 * de RH · Pausas (`resumoPausas`), inclusive a que ficou aberta num dia já passado (o fechamento do dia não encerra
 * a pausa): conta até o fim do dia dela, como lá. Hoje não entra no Desempenho, então o número não depende do relógio.
 */
export async function lerExtras(de: string, ate: string, db: Leitor, setores: readonly SetorId[] = SETORES): Promise<ExtrasDoDesempenho> {
  const [pausas, pacotes, perdasInj] = await Promise.all([
    db
      .select({
        setorId: pausa.setorId,
        dia: pausa.dia,
        inicio: pausa.inicio,
        fim: pausa.fim,
        categoriaId: pausa.categoriaId,
        categoria: pausaCategoria.nome,
        cor: pausaCategoria.cor,
      })
      .from(pausa)
      .leftJoin(pausaCategoria, eq(pausaCategoria.id, pausa.categoriaId))
      .where(
        and(
          inArray(pausa.setorId, [...setores]),
          gte(pausa.dia, de),
          lte(pausa.dia, ate),
          eq(pausa.planejada, false),
        ),
      ),
    setores.includes("tes")
      ? db
          .select({
            dia: registroProducao.dia,
            medidaId: registroProducao.medidaId,
            placasPorPacote: sql<number>`(${registroProducao.placas} / ${registroProducao.quantidade})::int`.mapWith(Number),
            pacotes: sql<number>`sum(${registroProducao.quantidade})::int`.mapWith(Number),
          })
          .from(registroProducao)
          .where(
            and(
              eq(registroProducao.setorId, "tes"),
              eq(registroProducao.tipo, "tes_pacote"),
              gte(registroProducao.dia, de),
              lte(registroProducao.dia, ate),
            ),
          )
          .groupBy(registroProducao.dia, registroProducao.medidaId, sql`(${registroProducao.placas} / ${registroProducao.quantidade})::int`)
      : Promise.resolve([]),
    setores.includes("inj")
      ? db
          .select({ dia: vProducaoDia.dia, medidaId: vProducaoDia.medidaId, tipo: vProducaoDia.tipo, quantidade: vProducaoDia.quantidade })
          .from(vProducaoDia)
          .where(and(eq(vProducaoDia.setorId, "inj"), inArray(vProducaoDia.tipo, [...TIPOS_PERDA_INJ]), gte(vProducaoDia.dia, de), lte(vProducaoDia.dia, ate)))
      : Promise.resolve([]),
  ]);
  return {
    pausas: pausas.map((p) => {
      const lida = { dia: String(p.dia), inicio: new Date(p.inicio).toISOString(), fim: p.fim ? new Date(p.fim).toISOString() : null };
      return {
        setorId: p.setorId as SetorId,
        ...lida,
        categoriaId: p.categoriaId ?? null,
        categoria: p.categoria ?? null,
        cor: p.cor ?? null,
        minutos: minutosDaPausa(lida, new Date()),
      };
    }),
    pacotes: pacotes
      .map((p) => ({ dia: String(p.dia), medidaId: Number(p.medidaId), placasPorPacote: Number(p.placasPorPacote), pacotes: Number(p.pacotes) }))
      .filter((p) => p.pacotes !== 0),
    perdasInj: perdasInj.map((p) => ({ dia: String(p.dia), medidaId: Number(p.medidaId), tipo: p.tipo as TipoRegistro, quantidade: Number(p.quantidade) })),
  };
}

/** Metas dos três setores, dias úteis do mês de hoje e o cadastro de medidas. */
export async function lerConfiguracao(hoje: string, ate: string, db: Leitor): Promise<ConfigDoDesempenho> {
  const fimDoMes = new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const [metas, calendario, medidas] = await Promise.all([
    db
      .select({ setorId: metaSetor.setorId, placasDia: metaSetor.placasDia, vigenteDe: metaSetor.vigenteDe })
      .from(metaSetor)
      .where(lte(metaSetor.vigenteDe, ate > fimDoMes ? ate : fimDoMes)),
    db
      .select({ diasUteis: calendarioMes.diasUteis })
      .from(calendarioMes)
      .where(and(eq(calendarioMes.ano, Number(hoje.slice(0, 4))), eq(calendarioMes.mes, Number(hoje.slice(5, 7))))),
    db
      .select({ id: medida.id, comprimentoM: medida.comprimentoM, areaM2: medida.areaM2, ordem: medida.ordem, ativa: medida.ativa })
      .from(medida)
      .orderBy(medida.ordem),
  ]);
  return {
    metas: metas.map((m) => ({ setorId: m.setorId, placasDia: Number(m.placasDia), vigenteDe: String(m.vigenteDe) })),
    diasUteis: calendario[0] ? Number(calendario[0].diasUteis) : null,
    medidas: medidas.map((m) => ({ ...m, comprimentoM: Number(m.comprimentoM), areaM2: Number(m.areaM2) })),
  };
}

/** Meio-dia de `dia` em São Paulo: o "agora" das leituras em cache (que não leem o relógio). */
const meioDia = (dia: string) => new Date(`${dia}T12:00:00-03:00`);

export type OpcoesDesempenho = {
  db?: Leitor;
  /** Leitura dos dias fechados (padrão: `dadosFechadosEmCache` do histórico). Os testes passam o PGlite. */
  lerFechados?: (setorId: SetorId, de: string, ate: string) => Promise<LinhasDoHistorico>;
};

/** O Desempenho do período, sem cache. `hoje` = dia de hoje na fábrica (não entra). */
export async function lerDesempenho(periodo: PeriodoComGrade, hoje: string, { db, lerFechados }: OpcoesDesempenho = {}): Promise<Desempenho> {
  const leitor = db ?? dbLeitura();
  const { de, ate } = trechoDeLeitura(hoje);
  const agora = meioDia(hoje);
  const doSetor = (s: SetorId) => historicoDoSetor(s, de, ate, null, { agora, db: leitor, ...(lerFechados ? { lerFechados } : {}) });
  const [inj, mon, tes, extras, config] = await Promise.all([
    doSetor("inj"),
    doSetor("mon"),
    doSetor("tes"),
    lerExtras(de, ate, leitor),
    lerConfiguracao(hoje, ate, leitor),
  ]);
  return montarDesempenho({ periodo, hoje, historicos: { inj, mon, tes }, extras, config });
}

/** Tags da entrada em cache: `mes:<setor>:<mes>` de cada setor e mês do trecho, metas e medidas. */
export function tagsDoDesempenho(hoje: string): string[] {
  const { de, ate } = trechoDeLeitura(hoje);
  const meses = mesesDoTrecho(de, ate);
  return [...SETORES.flatMap((s) => meses.map((m) => tagDoMes(s, `${m}-01`))), "config:metas", "config:medidas"];
}

async function desempenhoEmCache(periodo: PeriodoComGrade, hoje: string): Promise<Desempenho> {
  "use cache";
  cacheLife("hours");
  cacheTag(...tagsDoDesempenho(hoje));
  return lerDesempenho(periodo, hoje);
}

/** O Desempenho do período (`7d` ou `mes`), até ontem, em cache por mês e setor. */
export async function desempenho(periodo: PeriodoComGrade, { agora = new Date() }: { agora?: Date } = {}): Promise<Desempenho> {
  return desempenhoEmCache(periodo, diaDe(agora));
}

// ---------------------------------------------------------------------------
// Registro de um setor num dia (SCRUM-73)
// ---------------------------------------------------------------------------

/** O registro aberto, sem cache. */
export async function lerRegistroDoDia(setorId: SetorId, dia: string, hoje: string, db?: Leitor): Promise<RegistroDoDia> {
  const leitor = db ?? dbLeitura();
  const [linhas, extras, config, operadoras, correcoes] = await Promise.all([
    lerDadosDoHistorico(setorId, dia, dia, leitor),
    lerExtras(dia, dia, leitor, [setorId]),
    lerConfiguracao(hoje, dia, leitor),
    setorId === "mon"
      ? leitor
          .select({
            operadoraId: vMontagemDia.operadoraId,
            nome: operadora.nome,
            medidaId: vMontagemDia.medidaId,
            placas: sql<number>`sum(${vMontagemDia.placas})::int`.mapWith(Number),
          })
          .from(vMontagemDia)
          .leftJoin(operadora, eq(operadora.id, vMontagemDia.operadoraId))
          .where(eq(vMontagemDia.dia, dia))
          .groupBy(vMontagemDia.operadoraId, operadora.nome, vMontagemDia.medidaId)
      : Promise.resolve([]),
    leitor
      .select({
        id: correcaoRegistro.id,
        tipo: correcaoRegistro.tipo,
        usuario: usuario.nome,
        criadoEm: correcaoRegistro.criadoEm,
        motivo: correcaoRegistro.motivo,
        antes: correcaoRegistro.antes,
        depois: correcaoRegistro.depois,
      })
      .from(correcaoRegistro)
      .innerJoin(usuario, eq(usuario.id, correcaoRegistro.usuarioId))
      .where(and(eq(correcaoRegistro.setorId, setorId), eq(correcaoRegistro.dia, dia)))
      .orderBy(desc(correcaoRegistro.criadoEm)),
  ]);
  const historico = montarHistorico({ ...linhas, de: dia, ate: dia, hoje, agora: meioDia(hoje).toISOString() });
  // Só operadoras com placa (a linha sem operadora, como o lançamento sem divisão, fica no total por medida).
  const comDivisao: LinhaOperadoraDoDia[] = operadoras
    .filter((o) => o.operadoraId !== null && Number(o.placas) !== 0)
    .map((o) => ({ operadoraId: o.operadoraId, nome: o.nome ?? null, medidaId: Number(o.medidaId), placas: Number(o.placas) }))
    .toSorted((a, b) => (a.nome ?? "").localeCompare(b.nome ?? "") || a.medidaId - b.medidaId);
  const semOperadora = operadoras.filter((o) => o.operadoraId === null && Number(o.placas) !== 0);
  const lidas: CorrecaoLida[] = correcoes.map((c) => ({
    id: c.id,
    tipo: c.tipo === "lancamento" ? "lancamento" : "correcao",
    usuario: c.usuario,
    criadoEm: new Date(c.criadoEm).toISOString(),
    motivo: c.motivo,
    antes: (c.antes as Record<string, unknown> | null) ?? null,
    depois: (c.depois as Record<string, unknown> | null) ?? null,
  }));
  return montarRegistro({
    setorId,
    dia,
    historico,
    extras,
    // Com divisão: uma linha por operadora e medida (e o que não tem operadora também). Sem divisão: por medida.
    operadoras: comDivisao.length
      ? [
          ...comDivisao,
          ...semOperadora.map((o) => ({ operadoraId: null, nome: null, medidaId: Number(o.medidaId), placas: Number(o.placas) })),
        ]
      : [],
    correcoes: lidas,
    medidas: config.medidas,
    metas: config.metas,
  });
}

async function registroEmCache(setorId: SetorId, dia: string, hoje: string): Promise<RegistroDoDia> {
  "use cache";
  cacheLife("hours");
  cacheTag(tagDoDia(setorId, dia), tagDoMes(setorId, dia), "config:metas", "config:medidas");
  return lerRegistroDoDia(setorId, dia, hoje);
}

/** O registro de um setor num dia anterior a hoje, em cache pela tag do dia. */
export async function registroDoDia(setorId: SetorId, dia: string, { agora = new Date() }: { agora?: Date } = {}): Promise<RegistroDoDia> {
  return registroEmCache(setorId, dia, diaDe(agora));
}
