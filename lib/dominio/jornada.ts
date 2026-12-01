// Jornada = o dia de um setor (SCRUM-38 abre, SCRUM-44 fecha e reabre). Síntese de dados §2.8.
// Fechar não apaga nem copia nada: só marca o dia, e o número continua saindo da soma dos registros.
// Recebem o `tx` (Neon ou PGlite) e não importam o Next.
import { and, eq, isNull, lt, sql } from "drizzle-orm";

import { registrarAcao, type Ator } from "../auditoria/registrar-acao";
import type { Banco, Tx } from "../auth/banco";
import { tagPausas, tagsDoDia } from "../cache/tags";
import { jornada, lote, registroProducao, vProducaoDia } from "../db/schema";
import { fecharLote, type Lote } from "./lotes";
import { SEM_PRODUCAO, type TipoRegistro, valorDoSetor } from "./producao";
import { rejeitar } from "./rejeicao";
import { marcarMudanca, travarSetor } from "./setor-estado";
import type { SetorId } from "./tablets";
import { diaDe } from "./tempo";

// ---------------------------------------------------------------------------
// Regras puras
// ---------------------------------------------------------------------------

/** 23:59:59 do dia em São Paulo (a fábrica não tem horário de verão desde 2019). */
export function fimDoDia(dia: string): Date {
  return new Date(`${dia}T23:59:59-03:00`);
}

/**
 * Hora do fechamento automático: a do último registro; sem registro, a abertura; sem abertura,
 * o fim do dia.
 */
export function horaDoFechamentoAutomatico(
  dia: string,
  ultimoRegistro: Date | null,
  abertaEm: Date | null,
): Date {
  return ultimoRegistro ?? abertaEm ?? fimDoDia(dia);
}

/** Total zero só fecha com confirmação; o fechamento automático não pergunta. */
export function precisaConfirmarZero(total: number, fechamento: "manual" | "automatico"): boolean {
  return total === 0 && fechamento === "manual";
}

// ---------------------------------------------------------------------------
// Com o banco
// ---------------------------------------------------------------------------

export type Jornada = typeof jornada.$inferSelect;

/** A jornada do setor no dia, travada até o fim da transação. */
export async function jornadaDoDia(tx: Tx, setorId: SetorId, dia: string): Promise<Jornada | null> {
  const [j] = await tx
    .select()
    .from(jornada)
    .where(and(eq(jornada.setorId, setorId), eq(jornada.dia, dia)))
    .for("update");
  return j ?? null;
}

/**
 * A jornada do dia, criada se ainda não existe. Com `registro` (um toque de produção):
 * - `aberta_em` vira a hora do primeiro registro;
 * - a jornada criada aqui leva a `origem` de quem abriu (`tablet`, ou `esp32` quando o primeiro é um botão);
 * - se o dia é hoje e estava fechado, reabre e grava `jornada.reaberta` (produção nunca é recusada
 *   por causa de dia fechado). Item atrasado de um dia anterior já fechado entra sem reabrir.
 */
export async function abrirJornada(
  tx: Tx,
  a: {
    setorId: SetorId;
    dia: string;
    em: Date;
    hoje: string;
    registro: boolean;
    ator: Ator;
    origem?: "tablet" | "esp32";
  },
): Promise<Jornada> {
  await tx
    .insert(jornada)
    .values({ setorId: a.setorId, dia: a.dia, abertaEm: a.registro ? a.em : null, origem: a.origem ?? "tablet" })
    .onConflictDoNothing({ target: [jornada.setorId, jornada.dia] });
  let j = (await jornadaDoDia(tx, a.setorId, a.dia))!;
  if (!a.registro) return j;

  if (j.abertaEm === null || j.abertaEm.getTime() > a.em.getTime()) {
    [j] = await tx.update(jornada).set({ abertaEm: a.em }).where(eq(jornada.id, j.id)).returning();
  }
  if (j.fechadaEm !== null && a.dia === a.hoje) j = await reabrirJornada(tx, j, a.ator);
  return j;
}

export async function reabrirJornada(tx: Tx, j: Jornada, ator: Ator): Promise<Jornada> {
  const [aberta] = await tx
    .update(jornada)
    .set({
      fechadaEm: null,
      fechamento: null,
      fechadaPorTabletId: null,
      fechadaPorUsuarioId: null,
      fechadaComZero: false,
    })
    .where(eq(jornada.id, j.id))
    .returning();
  await registrarAcao(tx, {
    acao: "jornada.reaberta",
    ator,
    entidade: "jornada",
    entidadeId: j.id,
    antes: {
      setor_id: j.setorId,
      dia: j.dia,
      fechada_em: j.fechadaEm?.toISOString() ?? null,
      fechamento: j.fechamento,
    },
    depois: { fechada_em: null, fechamento: null },
  });
  return aberta;
}

/** Placas que contam do setor no dia, pela mesma view de todas as telas. Sem registro = 0. */
export async function totalDoDia(tx: Pick<Tx, "select">, setorId: SetorId, dia: string): Promise<number> {
  const linhas = await tx
    .select({ tipo: vProducaoDia.tipo, medidaId: vProducaoDia.medidaId, placas: vProducaoDia.placas })
    .from(vProducaoDia)
    .where(and(eq(vProducaoDia.setorId, setorId), eq(vProducaoDia.dia, dia)));
  const valor = valorDoSetor(
    setorId,
    linhas.map((l) => ({ tipo: l.tipo as TipoRegistro, medidaId: l.medidaId, placas: Number(l.placas) })),
  );
  return valor === SEM_PRODUCAO ? 0 : valor;
}

export type FechamentoJornada = {
  setorId: SetorId;
  dia: string;
  /** Hora do fechamento (manual: a do toque em "Fechar dia"; automático: a do último registro). */
  em: Date;
  fechamento: "manual" | "automatico";
  confirmouZero: boolean;
  /** Quem fechou: o tablet (manual) ou o sistema (cron). */
  ator: Ator;
};

/** `fechou` = a jornada mudou; `false` quando já estava fechada ou não existe (dia sem registro). */
export type ResultadoFechamento = { fechou: boolean; jornadaId: string | null };

/**
 * Fecha o dia do setor: fecha o lote aberto dele (`fim_do_dia`), grava a hora, quem fechou e o tipo
 * de fechamento, e registra `jornada.fechada`. Total zero só fecha manualmente com `confirmouZero`
 * (senão rejeita `falta_confirmar_zero`) e marca `fechada_com_zero`. Fechar de novo não muda nada.
 * Dia sem jornada (setor que não abriu) não cria jornada.
 */
export async function fecharJornada(tx: Tx, f: FechamentoJornada): Promise<ResultadoFechamento> {
  const j = await jornadaDoDia(tx, f.setorId, f.dia);
  if (!j) {
    if (f.fechamento === "manual" && !f.confirmouZero) rejeitar("falta_confirmar_zero");
    return { fechou: false, jornadaId: null };
  }
  if (j.fechadaEm !== null) return { fechou: false, jornadaId: j.id };

  const total = await totalDoDia(tx, f.setorId, f.dia);
  if (precisaConfirmarZero(total, f.fechamento) && !f.confirmouZero) rejeitar("falta_confirmar_zero");

  const tabletId = f.ator.tipo === "tablet" ? f.ator.tabletId : null;
  const [aberto] = await tx
    .select()
    .from(lote)
    .where(and(eq(lote.jornadaId, j.id), isNull(lote.fechadoEm)))
    .for("update");
  if (aberto) await fecharLote(tx, aberto as Lote, { em: f.em, motivo: "fim_do_dia", tabletId });

  await tx
    .update(jornada)
    .set({
      fechadaEm: f.em,
      fechamento: f.fechamento,
      fechadaPorTabletId: tabletId,
      fechadaComZero: total === 0,
    })
    .where(eq(jornada.id, j.id));

  await registrarAcao(tx, {
    acao: "jornada.fechada",
    ator: f.ator,
    entidade: "jornada",
    entidadeId: j.id,
    antes: { fechada_em: null },
    depois: {
      setor_id: f.setorId,
      dia: f.dia,
      fechada_em: f.em.toISOString(),
      fechamento: f.fechamento,
      fechada_com_zero: total === 0,
      total,
      ...(aberto ? { lote_fechado: aberto.id } : {}),
    },
  });
  return { fechou: true, jornadaId: j.id };
}

/** Jornadas ainda abertas de dias anteriores a `hoje`. */
export async function jornadasAbertasAntesDe(tx: Pick<Tx, "select">, hoje: string) {
  return tx
    .select({ id: jornada.id, setorId: jornada.setorId, dia: jornada.dia, abertaEm: jornada.abertaEm })
    .from(jornada)
    .where(and(isNull(jornada.fechadaEm), lt(jornada.dia, hoje)))
    .orderBy(jornada.dia, jornada.setorId);
}

/** Hora do último registro da jornada, ou nulo. */
export async function ultimoRegistroDaJornada(tx: Pick<Tx, "select">, jornadaId: string): Promise<Date | null> {
  const [linha] = await tx
    .select({ em: sql<Date | string | null>`max(${registroProducao.ocorridoEm})` })
    .from(registroProducao)
    .where(eq(registroProducao.jornadaId, jornadaId));
  return linha?.em ? new Date(linha.em) : null;
}

export type DiaFechado = { setorId: SetorId; dia: string; fechadaEm: string; comZero: boolean };

/**
 * Fechamento automático (cron diário, logo depois da meia-noite): fecha toda jornada ainda aberta de um dia
 * anterior a hoje (em São Paulo), com `fechamento = 'automatico'` e a hora do último registro. Hoje nunca
 * fecha. Rodar de novo não muda nada. Cada jornada na sua transação; devolve as tags a invalidar.
 */
export async function fecharDiasAbertos(
  banco: Banco,
  agora: Date = new Date(),
): Promise<{ fechados: DiaFechado[]; invalidar: string[] }> {
  const hoje = diaDe(agora);
  const abertas = await banco((tx) => jornadasAbertasAntesDe(tx, hoje));
  const fechados: DiaFechado[] = [];
  const invalidar = new Set<string>();

  for (const j of abertas) {
    const setorId = j.setorId as SetorId;
    const feito = await banco(async (tx) => {
      await travarSetor(tx, setorId);
      const em = horaDoFechamentoAutomatico(j.dia, await ultimoRegistroDaJornada(tx, j.id), j.abertaEm);
      const r = await fecharJornada(tx, {
        setorId,
        dia: j.dia,
        em,
        fechamento: "automatico",
        confirmouZero: true,
        ator: { tipo: "sistema" },
      });
      if (!r.fechou) return null;
      await marcarMudanca(tx, setorId, { agora });
      const [{ comZero }] = await tx
        .select({ comZero: jornada.fechadaComZero })
        .from(jornada)
        .where(eq(jornada.id, j.id));
      return { setorId, dia: j.dia, fechadaEm: em.toISOString(), comZero };
    });
    if (!feito) continue;
    fechados.push(feito);
    for (const tag of tagsDoDia(setorId, j.dia)) invalidar.add(tag);
    // A pausa aberta do dia fecha junto (`fechamento_dia`): RH · Pausas guarda os dias fechados (SCRUM-77).
    invalidar.add(tagPausas(j.dia));
  }
  return { fechados, invalidar: [...invalidar] };
}
