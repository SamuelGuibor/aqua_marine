// Porta única de escrita da produção (SCRUM-38; `jornada.fechar` do SCRUM-44). Síntese de dados §2.11 e §5.4.
// Todo toque do tablet (e o "+1" do botão ESP32, SCRUM-88) passa por `aplicarOperacao`, que roda dentro da transação do item: valida, calcula o dia,
// abre (ou reabre) a jornada, resolve o lote, confere o piso do "−1", grava e sobe a versão do setor.
// Uma regra que recusa lança `OperacaoRejeitada`: a transação volta e só a rejeição fica em `operacao_tablet`.
//
// `sincronizar` é o envio inteiro (`POST /api/tablet/sync`): vínculo, relógio, idempotência, ordem por `seq`,
// dependentes e revogação. Recebe o banco de fora (Neon na rota, PGlite no teste) e não importa o Next.
import { and, desc, eq, gt, sql } from "drizzle-orm";

import type { Ator } from "../auditoria/registrar-acao";
import { registrarAcao } from "../auditoria/registrar-acao";
import type { Banco, Tx } from "../auth/banco";
import { hashDoToken } from "../auth/token-tablet";
import { TAGS_ESTOQUE, tagsDoDia } from "../cache/tags";
import {
  estoqueMovimento,
  lote,
  medida,
  mesa,
  operacaoTablet,
  registroProducao,
  setorConfig,
  tablet,
  tabletVinculo,
} from "../db/schema";
import {
  type EnvelopeSync,
  envelopeSync,
  type ItemFila,
  itemFila,
  type MotivoRejeicao,
  type RespostaSync,
  type ResultadoItem,
} from "../validacao/sync";
import { realocarReservas, travarEstoque } from "./estoque-escrita";
import { abrirJornada, fecharJornada, jornadaDoDia, reabrirJornada } from "./jornada";
import {
  abrirLote,
  contaDoToque,
  descartarLoteVazio,
  desvioDoRelogio,
  fecharLote,
  horaCorrigida,
  loteDoId,
  loteAberto,
  loteDoToque,
  motivoAoFecharLote,
  placasDoPacoteValidas,
  reabrirLote,
  registrosNoLote,
  setorTemLote,
  tipoDoSetor,
  trocarMedidaDoLote,
  virarDia,
} from "./lotes";
import type { TipoRegistro } from "./producao";
import { aplicarDispensarAviso, aplicarEncerrarPausa, aplicarIniciarPausa, pausaNoRegistro } from "./pausas-escrita";
import { OperacaoRejeitada, rejeitar } from "./rejeicao";
import { marcarMudanca, travarSetor, versaoAtual, versaoDoSetor } from "./setor-estado";
import { deveAtualizarAcesso, type SetorId } from "./tablets";
import { diaDe } from "./tempo";

// ---------------------------------------------------------------------------
// aplicarOperacao
// ---------------------------------------------------------------------------

/** Quem registrou: o tablet do setor, ou o botão ESP32 de uma mesa (que só faz o "+1" da Montagem). */
export type QuemRegistra = { tabletId: string; botaoId?: undefined } | { tabletId: null; botaoId: string };

export type ContextoOperacao = QuemRegistra & {
  /** Setor do aparelho que enviou. */
  setorId: SetorId;
  /** Hora do servidor. */
  agora: Date;
  /** Hora do item já corrigida pelo desvio do relógio. */
  ocorridoEm: Date;
  /** Desvio aplicado (ms), gravado no registro; nulo quando o relógio estava certo. */
  desvioMs: number | null;
  /** Ids criados por itens rejeitados neste envio (lote novo, registro): quem aponta para eles é dependente. */
  rejeitados: ReadonlySet<string>;
};

/** O contexto de quem tem tablet: tudo o que não é o "+1" de um botão. */
type ContextoDoTablet = ContextoOperacao & { tabletId: string };

export type OperacaoAplicada = {
  /** Tags a invalidar (dia anterior a hoje, ou dia que fechou). */
  invalidar: string[];
};

type Efeito = OperacaoAplicada & { mudou: boolean; registroEm?: Date };
const NADA: Efeito = { invalidar: [], mudou: false };

/**
 * Aplica um item da fila dentro de `tx`. Lança `OperacaoRejeitada` (e a transação deve voltar) quando uma
 * regra recusa. Item que já tinha sido gravado (mesmo `registroId` ou `novoLoteId`) não grava de novo.
 */
export async function aplicarOperacao(tx: Tx, item: ItemFila, ctx: ContextoOperacao): Promise<OperacaoAplicada> {
  if (item.setor !== ctx.setorId) rejeitar("outro_setor");
  // O botão só soma uma placa numa mesa.
  if (ctx.botaoId && !(item.tipo === "registro" && item.dados.tipoRegistro === "mon_placa" && item.dados.quantidade === 1)) {
    rejeitar("dado_invalido");
  }
  await travarSetor(tx, ctx.setorId);
  // Seguro depois da guarda acima: só o "registro" chega sem tablet.
  const doTablet = ctx as ContextoDoTablet;

  let efeito: Efeito;
  switch (item.tipo) {
    case "registro":
      efeito = await aplicarRegistro(tx, item, ctx);
      break;
    case "registro.desfazer":
      efeito = await aplicarDesfazer(tx, item, doTablet);
      break;
    case "lote.fechar":
      efeito = await aplicarFecharLote(tx, item, doTablet);
      break;
    case "lote.medida":
      efeito = await aplicarMedidaDoLote(tx, item, doTablet);
      break;
    case "lote.reabrir":
      efeito = await aplicarReabrirLote(tx, item, doTablet);
      break;
    case "jornada.fechar":
      efeito = await aplicarFecharJornada(tx, item, doTablet);
      break;
    case "jornada.reabrir":
      efeito = await aplicarReabrirJornada(tx, item, doTablet);
      break;
    case "pausa.iniciar":
      efeito = await aplicarIniciarPausa(tx, item, doTablet);
      break;
    case "pausa.encerrar":
      efeito = await aplicarEncerrarPausa(tx, item, doTablet);
      break;
    case "aviso.dispensar":
      efeito = await aplicarDispensarAviso(tx, item, doTablet);
      break;
  }

  if (efeito.mudou) await marcarMudanca(tx, ctx.setorId, { agora: ctx.agora, registroEm: efeito.registroEm });
  return { invalidar: efeito.invalidar };
}

const atorDo = (ctx: ContextoOperacao): Ator =>
  ctx.botaoId ? { tipo: "botao" } : { tipo: "tablet", tabletId: ctx.tabletId! };

async function registroExiste(tx: Tx, id: string): Promise<boolean> {
  const [r] = await tx.select({ id: registroProducao.id }).from(registroProducao).where(eq(registroProducao.id, id));
  return Boolean(r);
}

async function medidaExiste(tx: Tx, id: number): Promise<boolean> {
  const [m] = await tx.select({ id: medida.id }).from(medida).where(eq(medida.id, id));
  return Boolean(m);
}

/** Saldo de um contador: o tipo no lote (Injetora e Teste) ou na mesa no dia (Montagem). */
async function saldo(
  tx: Tx,
  c: { tipo: TipoRegistro; loteId: string | null; mesaId: string | null; dia: string },
): Promise<number> {
  const onde = c.loteId
    ? and(eq(registroProducao.loteId, c.loteId), eq(registroProducao.tipo, c.tipo))
    : and(
        eq(registroProducao.setorId, "mon"),
        eq(registroProducao.mesaId, c.mesaId!),
        eq(registroProducao.dia, c.dia),
        eq(registroProducao.tipo, c.tipo),
      );
  const [linha] = await tx
    .select({ n: sql<number>`coalesce(sum(${registroProducao.quantidade}), 0)::int`.mapWith(Number) })
    .from(registroProducao)
    .where(onde);
  return linha?.n ?? 0;
}

/** O "−1" (ou o desfazer de um +1) só entra se o contador tiver saldo para tirar. */
async function exigirSaldo(tx: Tx, c: Parameters<typeof saldo>[1], tirar: number): Promise<void> {
  if ((await saldo(tx, c)) < tirar) rejeitar("sem_saldo");
}

// ---------------------------------------------------------------------------
// Estorno e estoque do pacote (SCRUM-58, SCRUM-56 CA3, SCRUM-59 CA2)
// ---------------------------------------------------------------------------

type Registro = typeof registroProducao.$inferSelect;

/**
 * Linhas que estornam `alvo` e ainda valem: um `desfazer` dele, ou um ajuste ("−1 de pacote") com
 * `estorna_id` nele que não foi desfeito. Condição para `where` de uma consulta sobre `registro_producao`.
 */
function estornoValidoDe(alvo: typeof registroProducao.id) {
  return sql`exists (
    select 1 from registro_producao e
    where e.estorna_id = ${alvo}
      and (e.natureza = 'desfazer'
        or (e.natureza = 'ajuste' and not exists (
          select 1 from registro_producao d where d.estorna_id = e.id and d.natureza = 'desfazer')))
  )`;
}

/** O registro já foi estornado (desfeito, ou tirado por um "−1 de pacote" que continua valendo). */
async function jaEstornado(tx: Tx, id: string): Promise<boolean> {
  const [r] = await tx
    .select({ id: registroProducao.id })
    .from(registroProducao)
    .where(and(eq(registroProducao.id, id), estornoValidoDe(registroProducao.id)));
  return Boolean(r);
}

/** O último pacote (toque) do lote ainda não estornado: é ele que o "−1 de pacote" tira. */
async function ultimoPacoteDoLote(tx: Tx, loteId: string): Promise<Registro | null> {
  const [r] = await tx
    .select()
    .from(registroProducao)
    .where(
      and(
        eq(registroProducao.loteId, loteId),
        eq(registroProducao.tipo, "tes_pacote"),
        eq(registroProducao.natureza, "toque"),
        sql`not ${estornoValidoDe(registroProducao.id)}`,
      ),
    )
    .orderBy(desc(registroProducao.ocorridoEm), desc(registroProducao.recebidoEm))
    .limit(1);
  return r ?? null;
}

/** Estoque físico da medida, em pacotes (Σ `estoque_movimento.pacotes`). */
async function estoqueFisico(tx: Tx, medidaId: number): Promise<number> {
  const [linha] = await tx
    .select({ n: sql<number>`coalesce(sum(${estoqueMovimento.pacotes}), 0)::int`.mapWith(Number) })
    .from(estoqueMovimento)
    .where(eq(estoqueMovimento.medidaId, medidaId));
  return linha?.n ?? 0;
}

/**
 * A entrada do estoque de um pacote (ou do estorno dele), na transação do registro. Tirar pacote que
 * deixaria o estoque físico da medida negativo é recusado (`sem_saldo`).
 */
async function entradaDoPacote(
  tx: Tx,
  e: { registroId: string; medidaId: number; pacotes: number; placas: number; tabletId: string; em: Date },
): Promise<void> {
  // O setor já está travado; a medida trava aqui, na mesma ordem das escritas do RH (estoque-escrita.ts).
  await travarEstoque(tx, [e.medidaId]);
  if (e.pacotes < 0 && (await estoqueFisico(tx, e.medidaId)) + e.pacotes < 0) rejeitar("sem_saldo");
  await tx
    .insert(estoqueMovimento)
    .values({
      tipo: "entrada",
      medidaId: e.medidaId,
      pacotes: e.pacotes,
      placas: e.placas,
      registroId: e.registroId,
      tabletId: e.tabletId,
      ocorridoEm: e.em,
    })
    .onConflictDoNothing();
  // Reserva automática (SCRUM-58 CA4): o disponível novo vai para as OP da medida; o "−1" que deixa o
  // disponível negativo libera da última.
  await realocarReservas(tx, e.medidaId, { agora: e.em });
}

async function limitesDoPacote(tx: Tx): Promise<{ min: number | null; max: number | null }> {
  const [c] = await tx
    .select({ min: setorConfig.placasPorPacoteMin, max: setorConfig.placasPorPacoteMax })
    .from(setorConfig)
    .where(eq(setorConfig.setorId, "tes"));
  return { min: c?.min ?? null, max: c?.max ?? null };
}

async function aplicarRegistro(
  tx: Tx,
  item: Extract<ItemFila, { tipo: "registro" }>,
  ctx: ContextoOperacao,
): Promise<Efeito> {
  const d = item.dados;
  const setorId = ctx.setorId;
  const em = ctx.ocorridoEm;
  const dia = diaDe(em);
  const hoje = diaDe(ctx.agora);

  if (!tipoDoSetor(setorId, d.tipoRegistro)) rejeitar("dado_invalido");
  // +1 é toque; −1 é ajuste.
  if ((d.quantidade === 1) !== (d.natureza === "toque")) rejeitar("dado_invalido");
  if (await registroExiste(tx, d.registroId)) return NADA;

  const ehPacote = d.tipoRegistro === "tes_pacote";
  // O "−1 de pacote" copia as placas do pacote que tira: `placasNoPacote` só vale no toque.
  if (ehPacote && d.natureza === "toque" && !placasDoPacoteValidas(d.placasNoPacote, await limitesDoPacote(tx))) {
    rejeitar("dado_invalido");
  }

  let medidaId = d.medidaId;
  let mesaId: string | null = null;
  let operadoraId: string | null = null;
  if (setorId === "mon") {
    if (!d.mesaId) rejeitar("dado_invalido");
    // A operadora e a medida são copiadas da mesa no momento do toque: trocar depois não muda o passado.
    const [m] = await tx.select().from(mesa).where(eq(mesa.id, d.mesaId));
    if (!m || !m.ativa || !m.operadoraId || m.medidaId === null) rejeitar("mesa_sem_configuracao");
    ({ medidaId, operadoraId } = m as { medidaId: number; operadoraId: string });
    mesaId = m.id;
  } else if (!(await medidaExiste(tx, medidaId))) {
    rejeitar("dado_invalido");
  }

  const origem = ctx.botaoId ? ("esp32" as const) : ("tablet" as const);
  const j = await abrirJornada(tx, { setorId, dia, em, hoje, registro: true, ator: atorDo(ctx), origem });

  let loteId: string | null = null;
  if (setorTemLote(setorId)) {
    const l = await loteDoToque(tx, {
      setorId,
      dia,
      em,
      loteId: d.loteId,
      medidaId,
      jornadaId: j.id,
      // Só Injetora e Teste têm lote: nunca é o botão.
      tabletId: ctx.tabletId!,
      rejeitados: ctx.rejeitados,
    });
    // O lote aceita mais de um tamanho: cada toque leva a medida que o aparelho tinha escolhida.
    loteId = l.id;
  }

  if (d.quantidade < 0) await exigirSaldo(tx, { tipo: d.tipoRegistro, loteId, mesaId, dia }, 1);

  // O toque conta e encerra a pausa aberta, ou fecha a lacuna sem resposta (SCRUM-47).
  const tagsDaPausa =
    d.natureza === "toque"
      ? await pausaNoRegistro(tx, { setorId, dia, em, hoje, jornadaId: j.id, tabletId: ctx.tabletId })
      : [];

  let conta = contaDoToque(d.tipoRegistro, d.quantidade, d.placasNoPacote);
  let estornaId: string | null = null;
  if (ehPacote && d.quantidade < 0) {
    const alvo = loteId ? await ultimoPacoteDoLote(tx, loteId) : null;
    if (!alvo) rejeitar("sem_saldo");
    conta = { placas: -alvo.placas, ciclos: 0 };
    estornaId = alvo.id;
    medidaId = alvo.medidaId;
  }
  await tx
    .insert(registroProducao)
    .values({
      id: d.registroId,
      setorId,
      dia,
      jornadaId: j.id,
      loteId,
      tipo: d.tipoRegistro,
      natureza: d.natureza,
      quantidade: d.quantidade,
      placas: conta.placas,
      ciclos: conta.ciclos,
      medidaId,
      mesaId,
      operadoraId,
      origem,
      tabletId: ctx.tabletId,
      botaoId: ctx.botaoId ?? null,
      estornaId,
      ocorridoEm: em,
      recebidoEm: ctx.agora,
      desvioRelogioMs: ctx.desvioMs,
    })
    .onConflictDoNothing({ target: registroProducao.id });

  const invalidar = [...(dia < hoje ? tagsDoDia(setorId, dia) : []), ...tagsDaPausa];
  if (ehPacote) {
    await entradaDoPacote(tx, {
      registroId: d.registroId,
      medidaId,
      pacotes: d.quantidade,
      placas: conta.placas,
      // Pacote é do Teste: nunca é o botão.
      tabletId: ctx.tabletId!,
      em,
    });
    invalidar.push(...TAGS_ESTOQUE);
  }
  return { invalidar, mudou: true, registroEm: em };
}

async function aplicarDesfazer(
  tx: Tx,
  item: Extract<ItemFila, { tipo: "registro.desfazer" }>,
  ctx: ContextoDoTablet,
): Promise<Efeito> {
  const { registroId, alvoId } = item.dados;
  if (await registroExiste(tx, registroId)) return NADA;

  const [alvo] = await tx.select().from(registroProducao).where(eq(registroProducao.id, alvoId));
  if (!alvo) rejeitar(ctx.rejeitados.has(alvoId) ? "depende_de_rejeitada" : "dado_invalido");
  if (alvo.setorId !== ctx.setorId) rejeitar("outro_setor");
  if (alvo.natureza !== "toque" && alvo.natureza !== "ajuste") rejeitar("dado_invalido");

  // Já desfeito, ou pacote já tirado por um "−1 de pacote" que continua valendo.
  if (await jaEstornado(tx, alvo.id)) rejeitar("ja_desfeito");

  // Desfazer um +1 tira do contador: precisa de saldo, como o "−1".
  if (alvo.quantidade > 0) {
    await exigirSaldo(tx, { tipo: alvo.tipo, loteId: alvo.loteId, mesaId: alvo.mesaId, dia: alvo.dia }, alvo.quantidade);
  }

  // A linha compensa o toque no dia, na jornada e no lote dele.
  const hoje = diaDe(ctx.agora);
  await abrirJornada(tx, {
    setorId: ctx.setorId,
    dia: alvo.dia,
    em: ctx.ocorridoEm,
    hoje,
    registro: true,
    ator: atorDo(ctx),
  });
  await tx
    .insert(registroProducao)
    .values({
      id: registroId,
      setorId: alvo.setorId,
      dia: alvo.dia,
      jornadaId: alvo.jornadaId,
      loteId: alvo.loteId,
      tipo: alvo.tipo,
      natureza: "desfazer",
      quantidade: -alvo.quantidade,
      placas: -alvo.placas,
      ciclos: -alvo.ciclos,
      medidaId: alvo.medidaId,
      mesaId: alvo.mesaId,
      operadoraId: alvo.operadoraId,
      origem: "tablet",
      tabletId: ctx.tabletId,
      estornaId: alvo.id,
      ocorridoEm: ctx.ocorridoEm,
      recebidoEm: ctx.agora,
      desvioRelogioMs: ctx.desvioMs,
    })
    .onConflictDoNothing({ target: registroProducao.id });

  const invalidar = alvo.dia < hoje ? tagsDoDia(alvo.setorId, alvo.dia) : [];
  if (alvo.tipo === "tes_pacote") {
    // Desfazer um pacote tira do estoque; desfazer um "−1 de pacote" devolve.
    await entradaDoPacote(tx, {
      registroId,
      medidaId: alvo.medidaId,
      pacotes: -alvo.quantidade,
      placas: -alvo.placas,
      tabletId: ctx.tabletId,
      em: ctx.ocorridoEm,
    });
    invalidar.push(...TAGS_ESTOQUE);
  }
  return { invalidar, mudou: true, registroEm: ctx.ocorridoEm };
}

async function aplicarFecharLote(
  tx: Tx,
  item: Extract<ItemFila, { tipo: "lote.fechar" }>,
  ctx: ContextoDoTablet,
): Promise<Efeito> {
  const setorId = ctx.setorId;
  if (!setorTemLote(setorId)) rejeitar("dado_invalido");
  const { loteId, novoLoteId, novaMedidaId } = item.dados;

  // Idempotente pelo lote novo: reenviar não abre um terceiro lote.
  if (await loteDoId(tx, novoLoteId)) return NADA;
  if (!(await medidaExiste(tx, novaMedidaId))) rejeitar("dado_invalido");
  if (ctx.rejeitados.has(loteId)) rejeitar("depende_de_rejeitada");

  const em = ctx.ocorridoEm;
  const dia = diaDe(em);
  // O lote de ontem já fecha pela virada; o que sobra aberto é o de hoje.
  const aberto = await virarDia(tx, setorId, dia);
  if (aberto && aberto.id !== loteId) rejeitar("lote_fechado");

  const j = await abrirJornada(tx, {
    setorId,
    dia,
    em,
    hoje: diaDe(ctx.agora),
    registro: false,
    ator: atorDo(ctx),
  });

  let fechado: { motivo: string; fechadoEm: string } | null = null;
  if (aberto) {
    const motivo = motivoAoFecharLote(aberto.medidaId, novaMedidaId);
    const fechadoEm = await fecharLote(tx, aberto, { em, motivo, tabletId: ctx.tabletId });
    fechado = { motivo, fechadoEm: fechadoEm.toISOString() };
  }
  const novo = await abrirLote(tx, {
    id: novoLoteId,
    setorId,
    jornadaId: j.id,
    dia,
    medidaId: novaMedidaId,
    em,
    tabletId: ctx.tabletId,
  });

  await registrarAcao(tx, {
    acao: "lote.fechado",
    ator: atorDo(ctx),
    entidade: "lote",
    entidadeId: aberto?.id ?? novo.id,
    antes: aberto ? { medida_id: aberto.medidaId, fechado_em: null } : null,
    depois: {
      ...(fechado ? { motivo_fechamento: fechado.motivo, fechado_em: fechado.fechadoEm } : {}),
      novo_lote_id: novo.id,
      nova_medida_id: novo.medidaId,
      sequencia: novo.sequencia,
    },
  });
  return { invalidar: [], mudou: true };
}

async function aplicarMedidaDoLote(
  tx: Tx,
  item: Extract<ItemFila, { tipo: "lote.medida" }>,
  ctx: ContextoDoTablet,
): Promise<Efeito> {
  if (!setorTemLote(ctx.setorId)) rejeitar("dado_invalido");
  const { loteId, medidaId } = item.dados;
  if (!(await medidaExiste(tx, medidaId))) rejeitar("dado_invalido");
  const l = await loteDoId(tx, loteId);
  if (!l) rejeitar(ctx.rejeitados.has(loteId) ? "depende_de_rejeitada" : "dado_invalido");
  if (l.setorId !== ctx.setorId) rejeitar("dado_invalido");
  const antes = l.medidaId;
  // Lote já fechado (pela virada ou pelo fim do dia): nada a trocar; os toques seguintes levam a medida deles.
  if (!(await trocarMedidaDoLote(tx, l, medidaId))) return NADA;
  await registrarAcao(tx, {
    acao: "lote.medida_alterada",
    ator: atorDo(ctx),
    entidade: "lote",
    entidadeId: l.id,
    antes: { medida_id: antes },
    depois: { medida_id: medidaId },
  });
  return { invalidar: [], mudou: true };
}

/**
 * Desfaz o "Fechar lote/pacote" (e o lote que o "Fechar dia" fechou): reabre o lote fechado de hoje e descarta o
 * lote aberto depois dele, que precisa estar vazio. Com toques no lote novo, recusa (`lote_fechado`).
 */
async function aplicarReabrirLote(
  tx: Tx,
  item: Extract<ItemFila, { tipo: "lote.reabrir" }>,
  ctx: ContextoDoTablet,
): Promise<Efeito> {
  if (!setorTemLote(ctx.setorId)) rejeitar("dado_invalido");
  const { loteId, loteAtualId } = item.dados;
  const alvo = await loteDoId(tx, loteId);
  if (!alvo || alvo.setorId !== ctx.setorId) rejeitar("dado_invalido");
  if (alvo.fechadoEm === null) return NADA;
  const hoje = diaDe(ctx.agora);
  if (alvo.dia !== hoje) rejeitar("lote_fechado");

  const aberto = await loteAberto(tx, ctx.setorId);
  if (aberto) {
    if (loteAtualId && aberto.id !== loteAtualId) rejeitar("lote_fechado");
    if (aberto.dia !== hoje || aberto.sequencia <= alvo.sequencia) rejeitar("lote_fechado");
    if ((await registrosNoLote(tx, aberto.id)) > 0) rejeitar("lote_fechado");
    await descartarLoteVazio(tx, aberto);
  }
  // Só o último lote fechado do dia volta: no meio da fila haveria dois lotes cobrindo a mesma hora.
  const [depois] = await tx
    .select({ id: lote.id })
    .from(lote)
    .where(and(eq(lote.setorId, ctx.setorId), eq(lote.dia, hoje), gt(lote.sequencia, alvo.sequencia)))
    .limit(1);
  if (depois) rejeitar("lote_fechado");

  await reabrirLote(tx, alvo);
  // O dia fechado junto (fim do dia) também volta: lote aberto em dia fechado não existe.
  const j = await jornadaDoDia(tx, ctx.setorId, hoje);
  if (j && j.fechadaEm !== null) await reabrirJornada(tx, j, atorDo(ctx));
  await registrarAcao(tx, {
    acao: "lote.reaberto",
    ator: atorDo(ctx),
    entidade: "lote",
    entidadeId: alvo.id,
    antes: { fechado_em: alvo.fechadoEm.toISOString(), motivo_fechamento: alvo.motivoFechamento },
    depois: { fechado_em: null, ...(aberto ? { lote_descartado: aberto.id } : {}) },
  });
  return { invalidar: tagsDoDia(ctx.setorId, hoje), mudou: true };
}

/** Desfaz o "Fechar dia" de hoje: reabre a jornada e o lote que ela fechou (`fim_do_dia`), se ainda for o último. */
async function aplicarReabrirJornada(
  tx: Tx,
  item: Extract<ItemFila, { tipo: "jornada.reabrir" }>,
  ctx: ContextoDoTablet,
): Promise<Efeito> {
  const { dia } = item.dados;
  if (dia !== diaDe(ctx.agora)) rejeitar("dado_invalido");
  const j = await jornadaDoDia(tx, ctx.setorId, dia);
  if (!j || j.fechadaEm === null) return NADA;
  await reabrirJornada(tx, j, atorDo(ctx));
  if (setorTemLote(ctx.setorId) && !(await loteAberto(tx, ctx.setorId))) {
    const [ultimo] = await tx
      .select()
      .from(lote)
      .where(and(eq(lote.setorId, ctx.setorId), eq(lote.dia, dia)))
      .orderBy(desc(lote.sequencia))
      .limit(1);
    if (ultimo && ultimo.motivoFechamento === "fim_do_dia") await reabrirLote(tx, ultimo);
  }
  return { invalidar: tagsDoDia(ctx.setorId, dia), mudou: true };
}

async function aplicarFecharJornada(
  tx: Tx,
  item: Extract<ItemFila, { tipo: "jornada.fechar" }>,
  ctx: ContextoDoTablet,
): Promise<Efeito> {
  const { dia, confirmouZero } = item.dados;
  if (dia > diaDe(ctx.agora)) rejeitar("dado_invalido");
  const r = await fecharJornada(tx, {
    setorId: ctx.setorId,
    dia,
    em: ctx.ocorridoEm,
    fechamento: "manual",
    confirmouZero,
    ator: atorDo(ctx),
  });
  return { invalidar: r.fechou ? tagsDoDia(ctx.setorId, dia) : [], mudou: r.fechou };
}

/** Ids que o item cria: quem aponta para eles depende dele. */
function idsCriados(item: ItemFila): string[] {
  switch (item.tipo) {
    case "registro":
    case "registro.desfazer":
      return [item.dados.registroId];
    case "lote.fechar":
      return [item.dados.novoLoteId];
    case "pausa.iniciar":
      return [item.dados.pausaId];
    case "jornada.fechar":
    case "jornada.reabrir":
    case "lote.medida":
    case "lote.reabrir":
    case "pausa.encerrar":
    case "aviso.dispensar":
      return [];
  }
}

// ---------------------------------------------------------------------------
// sincronizar (o envio inteiro)
// ---------------------------------------------------------------------------

export type { Banco };

export type VinculoDoToken = {
  vinculoId: string;
  tabletId: string;
  setorId: SetorId | null;
  modo: "setor" | "tv";
  revogadoEm: Date | null;
  ultimoAcessoEm: Date | null;
  appVersao: string | null;
};

/**
 * O vínculo dono do token, **inclusive revogado** (a fila de um tablet revogado ainda entrega o que foi
 * tocado antes da revogação). Nulo se o token não existe ou o tablet foi arquivado.
 */
export async function vinculoDoToken(tx: Pick<Tx, "select">, token: string | null): Promise<VinculoDoToken | null> {
  if (!token) return null;
  const [v] = await tx
    .select({
      vinculoId: tabletVinculo.id,
      tabletId: tablet.id,
      setorId: tablet.setorId,
      modo: tablet.modo,
      revogadoEm: tabletVinculo.revogadoEm,
      ultimoAcessoEm: tabletVinculo.ultimoAcessoEm,
      appVersao: tabletVinculo.appVersao,
      arquivadoEm: tablet.arquivadoEm,
    })
    .from(tabletVinculo)
    .innerJoin(tablet, eq(tablet.id, tabletVinculo.tabletId))
    .where(eq(tabletVinculo.tokenHash, hashDoToken(token)))
    .limit(1);
  if (!v || v.arquivadoEm) return null;
  return {
    vinculoId: v.vinculoId,
    tabletId: v.tabletId,
    setorId: v.setorId as SetorId | null,
    modo: v.modo,
    revogadoEm: v.revogadoEm,
    ultimoAcessoEm: v.ultimoAcessoEm,
    appVersao: v.appVersao,
  };
}

export type PedidoSync = {
  /** Token do `Authorization: Bearer` ou do cookie. */
  token: string | null;
  /** O corpo JSON como chegou (já lido). */
  corpo: unknown;
  agora?: Date;
};

export type SaidaSync =
  | {
      status: 200 | 401;
      corpo: RespostaSync & { erro?: "tablet_revogado" };
      invalidar: string[];
    }
  | { status: 400 | 401 | 403; corpo: { erro: "sem_tablet" | "sem_setor" | "dado_invalido" }; invalidar: [] };

class JaProcessado extends Error {}

const ehUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

type Campos = { tipo: string | null; seq: number | null; ocorridoEm: Date | null };

function camposDoBruto(bruto: unknown): Campos {
  const b = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const em = typeof b.ocorridoEm === "string" ? new Date(b.ocorridoEm) : null;
  return {
    tipo: typeof b.tipo === "string" ? b.tipo.slice(0, 64) : null,
    seq: Number.isSafeInteger(b.seq) ? (b.seq as number) : null,
    ocorridoEm: em && !Number.isNaN(em.getTime()) ? em : null,
  };
}

async function resultadoGravado(tx: Pick<Tx, "select">, id: string): Promise<ResultadoItem | null> {
  const [r] = await tx
    .select({ resultado: operacaoTablet.resultado, motivo: operacaoTablet.motivoRejeicao })
    .from(operacaoTablet)
    .where(eq(operacaoTablet.id, id));
  if (!r) return null;
  return r.resultado === "aplicada"
    ? { id, resultado: "aplicada" }
    : { id, resultado: "rejeitada", motivo: (r.motivo ?? "dado_invalido") as MotivoRejeicao };
}

/**
 * Processa um envio da fila. Cada item numa transação, em ordem de `seq`; a rejeição de um não trava os
 * outros, exceto os que dependem dele. Item repetido devolve o resultado gravado. Tudo o que chega (de um
 * tablet conhecido) fica em `operacao_tablet`.
 */
export async function sincronizar(banco: Banco, pedido: PedidoSync): Promise<SaidaSync> {
  const agora = pedido.agora ?? new Date();
  const vinculo = await banco((tx) => vinculoDoToken(tx, pedido.token));
  if (!vinculo) return { status: 401, corpo: { erro: "sem_tablet" }, invalidar: [] };
  if (vinculo.modo !== "setor" || !vinculo.setorId) {
    return { status: 403, corpo: { erro: "sem_setor" }, invalidar: [] };
  }
  const setorId = vinculo.setorId;

  const envelope = envelopeSync.safeParse(pedido.corpo);
  if (!envelope.success) return { status: 400, corpo: { erro: "dado_invalido" }, invalidar: [] };
  const env: EnvelopeSync = envelope.data;
  const desvioMs = desvioDoRelogio(new Date(env.enviadoEm), agora);

  const rejeitados = new Set<string>();
  const invalidar = new Set<string>();
  const resultados = new Map<number, ResultadoItem>();

  const gravarRejeicao = async (id: string, bruto: unknown, campos: Campos, motivo: MotivoRejeicao) => {
    await banco((tx) =>
      tx
        .insert(operacaoTablet)
        .values({
          id,
          tabletId: vinculo.tabletId,
          vinculoId: vinculo.vinculoId,
          setorId,
          ...campos,
          recebidoEm: agora,
          resultado: "rejeitada",
          motivoRejeicao: motivo,
          payload: bruto ?? null,
        })
        .onConflictDoNothing({ target: operacaoTablet.id }),
    );
    return (await banco((tx) => resultadoGravado(tx, id))) ?? { id, resultado: "rejeitada" as const, motivo };
  };

  // Validação de cada item; os válidos vão em ordem de `seq` (o envio já vem nela; a ordenação garante).
  const validos: { pos: number; item: ItemFila; bruto: unknown }[] = [];
  for (const [pos, bruto] of env.itens.entries()) {
    const lido = itemFila.safeParse(bruto);
    if (lido.success) {
      validos.push({ pos, item: lido.data, bruto });
      continue;
    }
    const id = (bruto as { id?: unknown } | null)?.id;
    resultados.set(
      pos,
      ehUuid(id)
        ? await gravarRejeicao(id, bruto, camposDoBruto(bruto), "dado_invalido")
        : { id: typeof id === "string" ? id : "", resultado: "rejeitada", motivo: "dado_invalido" },
    );
  }
  validos.sort((a, b) => a.item.seq - b.item.seq);

  for (const { pos, item, bruto } of validos) {
    const ocorridoEm = horaCorrigida(new Date(item.ocorridoEm), desvioMs, agora);
    const campos: Campos = { tipo: item.tipo, seq: item.seq, ocorridoEm };
    const rejeita = async (motivo: MotivoRejeicao) => {
      for (const id of idsCriados(item)) rejeitados.add(id);
      return gravarRejeicao(item.id, bruto, campos, motivo);
    };

    const visto = await banco((tx) => resultadoGravado(tx, item.id));
    if (visto) {
      if (visto.resultado === "rejeitada") for (const id of idsCriados(item)) rejeitados.add(id);
      resultados.set(pos, visto);
      continue;
    }

    if (vinculo.revogadoEm && ocorridoEm.getTime() >= vinculo.revogadoEm.getTime()) {
      resultados.set(pos, await rejeita("tablet_revogado"));
      continue;
    }

    try {
      const aplicada = await banco(async (tx) => {
        const [novo] = await tx
          .insert(operacaoTablet)
          .values({
            id: item.id,
            tabletId: vinculo.tabletId,
            vinculoId: vinculo.vinculoId,
            setorId,
            ...campos,
            recebidoEm: agora,
            resultado: "aplicada",
            payload: bruto,
          })
          .onConflictDoNothing({ target: operacaoTablet.id })
          .returning({ id: operacaoTablet.id });
        // Outro envio do mesmo item chegou junto: vale o resultado dele.
        if (!novo) throw new JaProcessado();
        return aplicarOperacao(tx, item, { setorId, tabletId: vinculo.tabletId, agora, ocorridoEm, desvioMs, rejeitados });
      });
      for (const tag of aplicada.invalidar) invalidar.add(tag);
      resultados.set(pos, { id: item.id, resultado: "aplicada" });
    } catch (erro) {
      if (erro instanceof OperacaoRejeitada) {
        resultados.set(pos, await rejeita(erro.motivo));
      } else if (erro instanceof JaProcessado) {
        const gravado = await banco((tx) => resultadoGravado(tx, item.id));
        resultados.set(pos, gravado ?? { id: item.id, resultado: "aplicada" });
      } else {
        throw erro;
      }
    }
  }

  // Último acesso (no máximo 1×/min) e versão do app do aparelho.
  const appVersao = env.appVersao ?? vinculo.appVersao;
  if (!vinculo.revogadoEm && (deveAtualizarAcesso(vinculo.ultimoAcessoEm, agora) || appVersao !== vinculo.appVersao)) {
    await banco((tx) =>
      tx.update(tabletVinculo).set({ ultimoAcessoEm: agora, appVersao }).where(eq(tabletVinculo.id, vinculo.vinculoId)),
    );
  }

  const versao = await banco((tx) => versaoAtual(tx, setorId));
  const corpo: RespostaSync = {
    resultados: env.itens.map((_, pos) => resultados.get(pos)!),
    agoraServidor: agora.toISOString(),
    versao: versaoDoSetor(diaDe(agora), versao),
  };
  if (vinculo.revogadoEm) {
    return { status: 401, corpo: { ...corpo, erro: "tablet_revogado" }, invalidar: [...invalidar] };
  }
  return { status: 200, corpo, invalidar: [...invalidar] };
}
