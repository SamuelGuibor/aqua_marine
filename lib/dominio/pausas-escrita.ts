// Escritas de pausa do tablet (SCRUM-47), dentro da porta única `aplicarOperacao` (a transação do item, com o
// setor já travado): `pausa.iniciar`, `pausa.encerrar` (Retomar), `aviso.dispensar` ("Não parou") e o efeito
// de um registro na pausa (encerra a aberta por contagem, ou fecha a lacuna sem resposta como "Sem motivo").
// A pausa é do setor inteiro; no máximo uma aberta por setor (índice `pausa_aberta_idx`).
import { and, eq, gt, gte, isNull, lt, lte, max, or } from "drizzle-orm";

import type { Tx } from "../auth/banco";
import { tagPausas } from "../cache/tags";
import { avisoDispensado, pausa, pausaCategoria, pausaMotivo, registroProducao, setorConfig } from "../db/schema";
import type { ItemFila } from "../validacao/sync";
import { abrirJornada } from "./jornada";
import { MINUTOS_AVISO_PADRAO } from "./pausas";
import { rejeitar } from "./rejeicao";
import type { SetorId } from "./tablets";
import { diaDe } from "./tempo";

/** O que cada escrita devolve para `aplicarOperacao` (mesma forma do `Efeito` de lá). */
export type EfeitoPausa = { invalidar: string[]; mudou: boolean };

export type ContextoPausa = {
  setorId: SetorId;
  tabletId: string;
  agora: Date;
  ocorridoEm: Date;
  rejeitados: ReadonlySet<string>;
};

const NADA: EfeitoPausa = { invalidar: [], mudou: false };
const MIN = 60_000;

/** 00:00 do dia em São Paulo (a fábrica não tem horário de verão). */
const inicioDoDia = (dia: string) => new Date(`${dia}T00:00:00-03:00`);

const tagsDaPausa = (dia: string, hoje: string) => (dia < hoje ? [tagPausas(dia)] : []);

/** `setor_config.minutos_aviso_parada` (padrão do seed sem linha). */
export async function minutosDoAviso(tx: Pick<Tx, "select">, setorId: SetorId): Promise<number> {
  const [c] = await tx
    .select({ m: setorConfig.minutosAvisoParada })
    .from(setorConfig)
    .where(eq(setorConfig.setorId, setorId));
  return c?.m ?? MINUTOS_AVISO_PADRAO[setorId];
}

/**
 * Última atividade do setor no dia, até `em` (inclusive): o maior entre o último toque de registro, o fim da
 * última pausa e o último "Não parou". `null` = nenhum toque no dia até ali (não existe parada).
 */
export async function ultimaAtividadeAte(
  tx: Pick<Tx, "select">,
  setorId: SetorId,
  dia: string,
  em: Date,
): Promise<Date | null> {
  const desde = inicioDoDia(dia);
  const [[r], [p], [d]] = await Promise.all([
    tx
      .select({ em: max(registroProducao.ocorridoEm) })
      .from(registroProducao)
      .where(
        and(
          eq(registroProducao.setorId, setorId),
          eq(registroProducao.dia, dia),
          eq(registroProducao.natureza, "toque"),
          lte(registroProducao.ocorridoEm, em),
        ),
      ),
    tx
      .select({ em: max(pausa.fim) })
      .from(pausa)
      .where(and(eq(pausa.setorId, setorId), gte(pausa.fim, desde), lte(pausa.fim, em))),
    tx
      .select({ em: max(avisoDispensado.dispensadoEm) })
      .from(avisoDispensado)
      .where(
        and(
          eq(avisoDispensado.setorId, setorId),
          gte(avisoDispensado.dispensadoEm, desde),
          lte(avisoDispensado.dispensadoEm, em),
        ),
      ),
  ]);
  if (!r?.em) return null;
  const datas = [r.em, p?.em, d?.em].filter(Boolean).map((v) => new Date(v as Date | string).getTime());
  return new Date(Math.max(...datas));
}

async function pausaAberta(tx: Pick<Tx, "select">, setorId: SetorId) {
  const [p] = await tx
    .select()
    .from(pausa)
    .where(and(eq(pausa.setorId, setorId), isNull(pausa.fim)));
  return p ?? null;
}

export async function aplicarIniciarPausa(
  tx: Tx,
  item: Extract<ItemFila, { tipo: "pausa.iniciar" }>,
  ctx: ContextoPausa,
): Promise<EfeitoPausa> {
  const d = item.dados;
  const [existente] = await tx.select({ id: pausa.id }).from(pausa).where(eq(pausa.id, d.pausaId));
  if (existente) return NADA;
  if (await pausaAberta(tx, ctx.setorId)) rejeitar("ja_pausado");

  const [cat] = await tx
    .select()
    .from(pausaCategoria)
    .where(and(eq(pausaCategoria.id, d.categoriaId), eq(pausaCategoria.ativa, true)));
  if (!cat) rejeitar("dado_invalido");
  // "Outro" sem descrição não diz nada (SCRUM-101).
  if (cat.id === "outro" && !d.descricao?.trim()) rejeitar("dado_invalido");

  // Motivos ativos da categoria para este setor (os do setor e os comuns).
  const motivos = await tx
    .select({ id: pausaMotivo.id, nome: pausaMotivo.nome })
    .from(pausaMotivo)
    .where(
      and(
        eq(pausaMotivo.categoriaId, cat.id),
        eq(pausaMotivo.ativo, true),
        or(isNull(pausaMotivo.setorId), eq(pausaMotivo.setorId, ctx.setorId)),
      ),
    );
  let motivo: { id: string; nome: string } | null = null;
  if (d.motivoId) {
    motivo = motivos.find((m) => m.id === d.motivoId) ?? null;
    if (!motivo) rejeitar("dado_invalido");
  } else if (motivos.length > 0) {
    rejeitar("dado_invalido");
  }

  const em = ctx.ocorridoEm;
  const dia = diaDe(em);
  const hoje = diaDe(ctx.agora);
  const j = await abrirJornada(tx, {
    setorId: ctx.setorId,
    dia,
    em,
    hoje,
    registro: false,
    ator: { tipo: "tablet", tabletId: ctx.tabletId },
  });
  if (j.fechadaEm) rejeitar("dado_invalido");

  const doAviso = d.origem === "aviso_respondido";
  // Aviso respondido: retroativa à última atividade (o operador não ajusta). Manual: a hora do toque.
  const inicio = doAviso ? ((await ultimaAtividadeAte(tx, ctx.setorId, dia, em)) ?? em) : em;
  const avisoEm = doAviso
    ? d.avisoEm
      ? new Date(d.avisoEm)
      : new Date(inicio.getTime() + (await minutosDoAviso(tx, ctx.setorId)) * MIN)
    : null;

  await tx
    .insert(pausa)
    .values({
      id: d.pausaId,
      setorId: ctx.setorId,
      dia,
      jornadaId: j.id,
      inicio,
      origem: d.origem,
      categoriaId: cat.id,
      motivoId: motivo?.id ?? null,
      motivoTexto: motivo?.nome ?? null,
      planejada: cat.planejada,
      descricao: d.descricao?.trim() || null,
      avisoEm,
      respondidaEm: doAviso ? em : null,
      tabletId: ctx.tabletId,
    })
    .onConflictDoNothing({ target: pausa.id });
  return { invalidar: tagsDaPausa(dia, hoje), mudou: true };
}

export async function aplicarEncerrarPausa(
  tx: Tx,
  item: Extract<ItemFila, { tipo: "pausa.encerrar" }>,
  ctx: ContextoPausa,
): Promise<EfeitoPausa> {
  const { pausaId } = item.dados;
  const [p] = await tx.select().from(pausa).where(eq(pausa.id, pausaId));
  if (!p) rejeitar(ctx.rejeitados.has(pausaId) ? "depende_de_rejeitada" : "dado_invalido");
  if (p.setorId !== ctx.setorId) rejeitar("outro_setor");
  // Já encerrada (Retomar no outro aparelho, ou um toque contou): nada a fazer.
  if (p.fim) return NADA;
  const fim = new Date(Math.max(ctx.ocorridoEm.getTime(), new Date(p.inicio).getTime()));
  await tx.update(pausa).set({ fim, encerradaPor: "retomar" }).where(eq(pausa.id, p.id));
  return { invalidar: tagsDaPausa(p.dia, diaDe(ctx.agora)), mudou: true };
}

export async function aplicarDispensarAviso(
  tx: Tx,
  item: Extract<ItemFila, { tipo: "aviso.dispensar" }>,
  ctx: ContextoPausa,
): Promise<EfeitoPausa> {
  const d = item.dados;
  const [existente] = await tx
    .select({ id: avisoDispensado.id })
    .from(avisoDispensado)
    .where(eq(avisoDispensado.id, d.avisoId));
  if (existente) return NADA;
  await tx
    .insert(avisoDispensado)
    .values({
      id: d.avisoId,
      setorId: ctx.setorId,
      tabletId: ctx.tabletId,
      ultimoRegistroEm: d.ultimoRegistroEm ? new Date(d.ultimoRegistroEm) : null,
      avisoEm: new Date(d.avisoEm),
      dispensadoEm: ctx.ocorridoEm,
    })
    .onConflictDoNothing({ target: avisoDispensado.id });
  // `marcarMudanca` (em `aplicarOperacao`) sobe a versão e adianta `setor_estado.ultima_atividade_em`.
  return NADA_COM_MUDANCA;
}

const NADA_COM_MUDANCA: EfeitoPausa = { invalidar: [], mudou: true };

/**
 * Efeito de um toque de registro na pausa, antes de gravar o registro:
 * - com pausa aberta (iniciada até o toque): o registro conta e encerra a pausa (`encerrada_por = 'contagem'`);
 * - sem pausa: se o toque chega `minutos_aviso_parada` ou mais depois da última atividade do dia e nenhuma pausa
 *   cobre o intervalo, grava a lacuna "Sem motivo" (`aviso_sem_resposta`, sem categoria) da última atividade
 *   até o toque, para o RH classificar (SCRUM-78).
 * Devolve as tags a invalidar (dia anterior).
 */
export async function pausaNoRegistro(
  tx: Tx,
  r: { setorId: SetorId; dia: string; em: Date; hoje: string; jornadaId: string; tabletId: string | null },
): Promise<string[]> {
  const aberta = await pausaAberta(tx, r.setorId);
  if (aberta) {
    if (new Date(aberta.inicio).getTime() > r.em.getTime()) return [];
    await tx.update(pausa).set({ fim: r.em, encerradaPor: "contagem" }).where(eq(pausa.id, aberta.id));
    return tagsDaPausa(aberta.dia, r.hoje);
  }

  const ultima = await ultimaAtividadeAte(tx, r.setorId, r.dia, r.em);
  if (!ultima) return [];
  const limite = await minutosDoAviso(tx, r.setorId);
  if (r.em.getTime() - ultima.getTime() < limite * MIN) return [];

  const [cobre] = await tx
    .select({ id: pausa.id })
    .from(pausa)
    .where(and(eq(pausa.setorId, r.setorId), lt(pausa.inicio, r.em), or(isNull(pausa.fim), gt(pausa.fim, ultima))))
    .limit(1);
  if (cobre) return [];

  await tx.insert(pausa).values({
    id: crypto.randomUUID(),
    setorId: r.setorId,
    dia: r.dia,
    jornadaId: r.jornadaId,
    inicio: ultima,
    fim: r.em,
    origem: "aviso_sem_resposta",
    planejada: false,
    avisoEm: new Date(ultima.getTime() + limite * MIN),
    encerradaPor: "contagem",
    tabletId: r.tabletId,
  });
  return tagsDaPausa(r.dia, r.hoje);
}
