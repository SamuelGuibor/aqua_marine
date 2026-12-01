// Lotes (Injetora: "lote"; Teste & Embalagem: "pacote atual") e as contas do toque (SCRUM-38).
// Síntese de dados §2.8 e §5.4. Em cima, regras puras; embaixo, as funções que recebem o `tx` da
// porta de escrita (como lib/auth/aparelho.ts: sem `next/*`, para o teste rodar no PGlite).
import { randomUUID } from "node:crypto";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";

import type { Tx } from "../auth/banco";
import { lote, registroProducao } from "../db/schema";
import { CICLOS, type TipoInjetora } from "./injetora";
import type { TipoRegistro } from "./producao";
import { rejeitar } from "./rejeicao";
import type { SetorId } from "./tablets";
import { validarPlacasPorPacote } from "./teste";

// ---------------------------------------------------------------------------
// Regras puras
// ---------------------------------------------------------------------------

/** Acima desta diferença entre o relógio do aparelho e o do servidor, a hora dos toques é corrigida. */
export const DESVIO_MAXIMO_MS = 2 * 60_000;

/**
 * Desvio do relógio do aparelho (servidor − aparelho, em ms) quando passa de 2 minutos; senão `null`
 * (diferença pequena é atraso de rede, não relógio errado).
 */
export function desvioDoRelogio(enviadoEm: Date, agoraServidor: Date): number | null {
  const desvio = agoraServidor.getTime() - enviadoEm.getTime();
  return Math.abs(desvio) > DESVIO_MAXIMO_MS ? desvio : null;
}

/** Hora do toque já corrigida pelo desvio, nunca depois do agora do servidor. */
export function horaCorrigida(ocorridoEm: Date, desvioMs: number | null, agoraServidor: Date): Date {
  const corrigida = ocorridoEm.getTime() + (desvioMs ?? 0);
  return new Date(Math.min(corrigida, agoraServidor.getTime()));
}

/** O tipo de registro é do setor: `inj_*` na Injetora, `mon_placa` na Montagem, `tes_*` no Teste. */
export function tipoDoSetor(setor: SetorId, tipo: TipoRegistro): boolean {
  if (setor === "mon") return tipo === "mon_placa";
  return tipo.startsWith(`${setor}_`);
}

/** Setores com lote. A Montagem conta por mesa. */
export function setorTemLote(setor: SetorId): setor is "inj" | "tes" {
  return setor !== "mon";
}

export type ContaDoToque = { placas: number; ciclos: number };

/**
 * Placas e ciclos gravados no toque (copiados: mudar a regra não muda o passado).
 * Placas = o que conta para a unidade do setor: boas da Injetora, montadas, e no Teste
 * quantidade × placas do pacote. Ciclos só na Injetora (boa de 2 = 2; o resto = 1), com o sinal.
 */
export function contaDoToque(
  tipo: TipoRegistro,
  quantidade: number,
  placasNoPacote?: number,
): ContaDoToque {
  if (tipo.startsWith("inj_")) {
    const conta = tipo === "inj_boa2" || tipo === "inj_boa1";
    return { placas: conta ? quantidade : 0, ciclos: quantidade * CICLOS[tipo as TipoInjetora] };
  }
  if (tipo === "mon_placa") return { placas: quantidade, ciclos: 0 };
  if (tipo === "tes_pacote") return { placas: quantidade * (placasNoPacote ?? 0), ciclos: 0 };
  return { placas: 0, ciclos: 0 };
}

/** Placas do pacote válidas: de 1 a 30 e dentro do mínimo e do máximo do setor, quando houver. */
export function placasDoPacoteValidas(
  n: number | undefined,
  limites: { min: number | null; max: number | null } = { min: null, max: null },
): n is number {
  if (n === undefined || !validarPlacasPorPacote(n)) return false;
  if (limites.min !== null && n < limites.min) return false;
  if (limites.max !== null && n > limites.max) return false;
  return true;
}

export type MotivoFechamentoLote = "manual" | "troca_medida" | "fim_do_dia" | "virada_do_dia";

/** "Fechar lote" do operador: troca de medida ou fechamento manual. */
export function motivoAoFecharLote(medidaAtual: number, novaMedida: number): MotivoFechamentoLote {
  return medidaAtual === novaMedida ? "manual" : "troca_medida";
}

/** O lote não fecha antes de ter aberto (o banco exige `fechado_em >= aberto_em`). */
export function horaDeFechar(abertoEm: Date, em: Date): Date {
  return em.getTime() < abertoEm.getTime() ? abertoEm : em;
}

/** Um toque cai na janela de um lote fechado (atraso da fila de outro aparelho). */
export function dentroDaJanela(
  em: Date,
  janela: { abertoEm: Date; fechadoEm: Date | null },
): boolean {
  const t = em.getTime();
  return t >= janela.abertoEm.getTime() && (janela.fechadoEm === null || t <= janela.fechadoEm.getTime());
}

// ---------------------------------------------------------------------------
// Com o banco (recebem o `tx` da transação do item)
// ---------------------------------------------------------------------------

export type Lote = typeof lote.$inferSelect;

/** O lote aberto do setor, travado até o fim da transação. */
export async function loteAberto(tx: Tx, setorId: SetorId): Promise<Lote | null> {
  const [l] = await tx
    .select()
    .from(lote)
    .where(and(eq(lote.setorId, setorId), isNull(lote.fechadoEm)))
    .for("update");
  return l ?? null;
}

export async function loteDoId(tx: Tx, id: string): Promise<Lote | null> {
  const [l] = await tx.select().from(lote).where(eq(lote.id, id));
  return l ?? null;
}

/**
 * Abre um lote. Idempotente pelo `id` (gerado no aparelho). Com `jaFechado`, o lote nasce fechado na mesma
 * hora (toque atrasado de um dia anterior: o índice de "um aberto por setor" não deixa abrir outro).
 */
export async function abrirLote(
  tx: Tx,
  a: {
    id: string;
    setorId: SetorId;
    jornadaId: string;
    dia: string;
    medidaId: number;
    em: Date;
    tabletId: string | null;
    jaFechado?: MotivoFechamentoLote;
  },
): Promise<Lote> {
  const [{ n }] = await tx
    .select({ n: count() })
    .from(lote)
    .where(and(eq(lote.setorId, a.setorId), eq(lote.dia, a.dia)));
  await tx
    .insert(lote)
    .values({
      id: a.id,
      setorId: a.setorId,
      jornadaId: a.jornadaId,
      dia: a.dia,
      medidaId: a.medidaId,
      sequencia: Number(n) + 1,
      abertoEm: a.em,
      abertoPorTabletId: a.tabletId,
      ...(a.jaFechado ? { fechadoEm: a.em, motivoFechamento: a.jaFechado } : {}),
    })
    .onConflictDoNothing({ target: lote.id });
  return (await loteDoId(tx, a.id))!;
}

/** Fecha o lote (se ainda estiver aberto) e devolve a hora do fechamento. */
export async function fecharLote(
  tx: Tx,
  l: Lote,
  f: { em: Date; motivo: MotivoFechamentoLote; tabletId: string | null },
): Promise<Date> {
  const em = horaDeFechar(l.abertoEm, f.em);
  await tx
    .update(lote)
    .set({ fechadoEm: em, motivoFechamento: f.motivo, fechadoPorTabletId: f.tabletId })
    .where(and(eq(lote.id, l.id), isNull(lote.fechadoEm)));
  return em;
}

/** Troca a medida atual do lote aberto (a dos próximos toques). Lote já fechado não muda. */
export async function trocarMedidaDoLote(tx: Tx, l: Lote, medidaId: number): Promise<boolean> {
  if (l.fechadoEm !== null || l.medidaId === medidaId) return false;
  await tx.update(lote).set({ medidaId }).where(and(eq(lote.id, l.id), isNull(lote.fechadoEm)));
  return true;
}

/** Quantos registros o lote tem (um lote vazio pode ser descartado ao reabrir o anterior). */
export async function registrosNoLote(tx: Tx, loteId: string): Promise<number> {
  const [{ n }] = await tx.select({ n: count() }).from(registroProducao).where(eq(registroProducao.loteId, loteId));
  return Number(n);
}

/** Reabre um lote fechado (apaga a hora e o motivo do fechamento). */
export async function reabrirLote(tx: Tx, l: Lote): Promise<void> {
  await tx
    .update(lote)
    .set({ fechadoEm: null, motivoFechamento: null, fechadoPorTabletId: null })
    .where(eq(lote.id, l.id));
}

/** Descarta um lote vazio (aberto por engano junto com um fechamento desfeito). */
export async function descartarLoteVazio(tx: Tx, l: Lote): Promise<void> {
  // `Tx` não expõe `delete` (evento não se apaga); o lote é ESTADO e este está vazio, sem registro apontando.
  await tx.execute(sql`delete from lote where id = ${l.id} and fechado_em is null`);
}

/** Hora do último registro do lote, ou a abertura se ele está vazio. */
async function ultimoDoLote(tx: Tx, l: Lote): Promise<Date> {
  const [linha] = await tx
    .select({ em: sql<Date | string | null>`max(${registroProducao.ocorridoEm})` })
    .from(registroProducao)
    .where(eq(registroProducao.loteId, l.id));
  return linha?.em ? new Date(linha.em) : l.abertoEm;
}

/**
 * Virada do dia: o lote aberto de um dia anterior a `dia` fecha (`virada_do_dia`) na hora do seu
 * último registro. Devolve o lote que continua aberto (nulo se fechou).
 */
export async function virarDia(tx: Tx, setorId: SetorId, dia: string): Promise<Lote | null> {
  const aberto = await loteAberto(tx, setorId);
  if (!aberto || aberto.dia >= dia) return aberto;
  await fecharLote(tx, aberto, { em: await ultimoDoLote(tx, aberto), motivo: "virada_do_dia", tabletId: null });
  return null;
}

/**
 * O lote em que o toque entra (síntese §5.4.5):
 * 1. o lote informado, se está aberto, ou se o toque cai na janela dele no mesmo dia;
 * 2. senão, o lote aberto, se for do mesmo dia (o lote aceita mais de um tamanho: a medida vai em cada toque);
 * 3. dia anterior sem lote certo: o último lote daquele dia;
 * 4. sem nenhum: abre um (com o id do aparelho, se for novo). Toque nunca é recusado por falta de lote.
 */
export async function loteDoToque(
  tx: Tx,
  t: {
    setorId: "inj" | "tes";
    dia: string;
    em: Date;
    loteId?: string;
    medidaId: number;
    jornadaId: string;
    tabletId: string | null;
    rejeitados: ReadonlySet<string>;
  },
): Promise<Lote> {
  const aberto = await virarDia(tx, t.setorId, t.dia);

  let informadoExiste = false;
  if (t.loteId) {
    const informado = await loteDoId(tx, t.loteId);
    if (informado && informado.setorId === t.setorId) {
      informadoExiste = true;
      if (informado.fechadoEm === null) return informado;
      if (informado.dia === t.dia && dentroDaJanela(t.em, informado)) return informado;
    } else if (!informado && t.rejeitados.has(t.loteId)) {
      rejeitar("depende_de_rejeitada");
    }
  }

  if (aberto && aberto.dia === t.dia) return aberto;

  const id = t.loteId && !informadoExiste ? t.loteId : randomUUID();
  if (aberto) {
    // O toque é de um dia anterior ao do lote aberto (fila atrasada): vai para o último lote daquele dia;
    // sem nenhum, para um lote daquele dia que já nasce fechado.
    const [doDia] = await tx
      .select()
      .from(lote)
      .where(and(eq(lote.setorId, t.setorId), eq(lote.dia, t.dia)))
      .orderBy(desc(lote.sequencia))
      .limit(1);
    if (doDia) return doDia;
    return abrirLote(tx, { ...t, id, jaFechado: "virada_do_dia" });
  }

  return abrirLote(tx, {
    id,
    setorId: t.setorId,
    jornadaId: t.jornadaId,
    dia: t.dia,
    medidaId: t.medidaId,
    em: t.em,
    tabletId: t.tabletId,
  });
}
