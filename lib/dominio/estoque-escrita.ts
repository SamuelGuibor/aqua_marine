// Escrita do estoque e das Ordens de Produção (SCRUM-58; síntese de dados §2.9). Sem `next/*`: roda na Server
// Action do RH (`lib/acoes/pedidos.ts`), na porta do tablet (`aplicar-operacao.ts`) e nos testes (PGlite).
//
// Trava: toda escrita trava primeiro `setor_estado('tes')` (o mesmo lock do tablet do Teste, que grava as entradas)
// e depois a linha de cada `medida` mexida (`for update`, em ordem de id): ordem única, sem deadlock, e o saldo lido
// dentro da transação é o de verdade ("o estoque nunca fica negativo").
// Depois de qualquer movimento de uma medida, `realocarReservas` distribui o disponível entre as OP dela.
// `estoque_movimento` e `op_evento` são de EVENTO: só insert. Quem fez vai em `registro_acao` (mesma transação), e a
// versão do Teste sobe (`subirVersaoDoSetor`) para o tablet ver o estoque e as OP novos.
// O `id` que o formulário gera (`idem`) vira o id da OP ou do movimento: o duplo clique não grava duas vezes.
import { and, eq, inArray, ne, sql } from "drizzle-orm";

import { diferenca } from "../auditoria/limpar";
import type { Origem } from "../auditoria/registrar-acao";
import { registrarAcao } from "../auditoria/registrar-acao";
import type { Tx } from "../auth/banco";
import { estoqueMovimento, medida, opEvento, ordemProducao } from "../db/schema";
import { distribuirDisponivel, placasDe } from "./estoque";
import {
  conferirCancelamento,
  conferirExpedicao,
  conferirPedidos,
  type ErroDaOP,
  estadoDaOP,
  type EstadoOP,
} from "./ordens";
import { subirVersaoDoSetor, travarSetor } from "./setor-estado";
import { diaDe } from "./tempo";

export type Autor = { usuarioId: string; origem?: Origem };

export type ErroDoEstoque =
  | ErroDaOP
  | "motivo_vazio"
  | "estoque_negativo"
  | "medida_invalida"
  | "nao_encontrada"
  | "texto_longo";

export type Falha = { ok: false; erro: ErroDoEstoque };
const falha = (erro: ErroDoEstoque): Falha => ({ ok: false, erro });

const LIMITE_TEXTO = 500;

// ---------------------------------------------------------------------------
// Trava e saldo
// ---------------------------------------------------------------------------

/** Trava o Teste e as medidas (em ordem de id), até o fim da transação. */
export async function travarEstoque(tx: Tx, medidaIds: readonly number[]): Promise<void> {
  await travarSetor(tx, "tes");
  for (const id of [...new Set(medidaIds)].sort((a, b) => a - b)) {
    await tx.select({ id: medida.id }).from(medida).where(eq(medida.id, id)).for("update");
  }
}

export type SomasDaMedida = { pacotes: number; reservado: number; placas: number; movimentos: number };

/** Σ do razão de uma medida (físico, reservado, placas) e o nº de movimentos. */
export async function somasDaMedida(tx: Pick<Tx, "select">, medidaId: number): Promise<SomasDaMedida> {
  const [l] = await tx
    .select({
      pacotes: sql<number>`coalesce(sum(${estoqueMovimento.pacotes}), 0)::int`.mapWith(Number),
      reservado: sql<number>`coalesce(sum(${estoqueMovimento.reservado}), 0)::int`.mapWith(Number),
      placas: sql<number>`coalesce(sum(${estoqueMovimento.placas}), 0)::int`.mapWith(Number),
      movimentos: sql<number>`count(*)::int`.mapWith(Number),
    })
    .from(estoqueMovimento)
    .where(eq(estoqueMovimento.medidaId, medidaId));
  return l ?? { pacotes: 0, reservado: 0, placas: 0, movimentos: 0 };
}

const fisicoDe = (s: SomasDaMedida) => ({ fisico: s.pacotes, placas: s.placas });

type OP = typeof ordemProducao.$inferSelect;

async function opParaEscrever(tx: Tx, id: string): Promise<OP | null> {
  const [op] = await tx.select().from(ordemProducao).where(eq(ordemProducao.id, id)).for("update");
  return op ?? null;
}

/**
 * Muda o reservado de uma OP em `delta` (+ reserva, − liberação): movimento, contador, estado e linha do tempo
 * (`atendida` quando chega ao pedido). `usuarioId` nulo = reserva automática.
 */
async function moverReserva(
  tx: Tx,
  op: OP,
  delta: number,
  { agora, usuarioId, motivo }: { agora: Date; usuarioId: string | null; motivo?: string },
): Promise<OP> {
  const tipo = delta > 0 ? "reserva" : "liberacao";
  await tx.insert(estoqueMovimento).values({
    tipo,
    medidaId: op.medidaId,
    pacotes: 0,
    placas: 0,
    reservado: delta,
    opId: op.id,
    usuarioId,
    ocorridoEm: agora,
  });
  const reservados = op.pacotesReservados + delta;
  const estado = estadoDaOP({
    pedidos: op.pacotesPedidos,
    reservados,
    expedidos: op.pacotesExpedidos,
    cancelada: op.estado === "cancelada",
  });
  const [nova] = await tx
    .update(ordemProducao)
    .set({ pacotesReservados: reservados, estado })
    .where(eq(ordemProducao.id, op.id))
    .returning();
  await tx.insert(opEvento).values({
    opId: op.id,
    tipo,
    pacotes: Math.abs(delta),
    usuarioId,
    detalhe: motivo ? { motivo } : null,
    ocorridoEm: agora,
  });
  if (estado === "concluida" && op.estado !== "concluida") {
    await tx.insert(opEvento).values({ opId: op.id, tipo: "atendida", pacotes: reservados + op.pacotesExpedidos, ocorridoEm: agora });
  }
  return nova;
}

/**
 * Distribui o disponível da medida entre as OP não canceladas (por data de entrega e número, até o pedido);
 * disponível negativo libera da última. Chame com a medida travada, depois de qualquer movimento dela.
 * Devolve quantas OP mudaram.
 */
export async function realocarReservas(
  tx: Tx,
  medidaId: number,
  { agora, usuarioId = null }: { agora: Date; usuarioId?: string | null },
): Promise<number> {
  const s = await somasDaMedida(tx, medidaId);
  const disponivel = s.pacotes - s.reservado;
  if (disponivel === 0) return 0;
  const ops = await tx
    .select()
    .from(ordemProducao)
    .where(and(eq(ordemProducao.medidaId, medidaId), ne(ordemProducao.estado, "cancelada")))
    .for("update");
  const deltas = distribuirDisponivel(
    disponivel,
    ops.map((o) => ({
      id: o.id,
      numero: o.numero,
      dataEntrega: o.dataEntrega,
      pedidos: o.pacotesPedidos,
      reservados: o.pacotesReservados,
      expedidos: o.pacotesExpedidos,
    })),
  );
  for (const { opId, delta } of deltas) {
    await moverReserva(tx, ops.find((o) => o.id === opId) as OP, delta, { agora, usuarioId });
  }
  return deltas.length;
}

// ---------------------------------------------------------------------------
// Ajuste e saldo inicial
// ---------------------------------------------------------------------------

export type DadosAjuste = {
  /** Id do movimento (o `idem` do formulário). */
  id: string;
  medidaId: number;
  /** Com sinal: + entra, − sai. */
  pacotes: number;
  /** Com o mesmo sinal (ou 0). */
  placas: number;
  motivo: string;
};

/**
 * Ajuste do estoque com motivo obrigatório (SCRUM-58 CA6, SCRUM-76 CA5–CA7). O primeiro ajuste positivo de uma
 * medida sem nenhum movimento é o `saldo_inicial`. Deixar o físico (pacotes ou placas) negativo é recusado.
 */
export async function ajustarEstoque(
  tx: Tx,
  d: DadosAjuste,
  autor: Autor,
  agora: Date,
): Promise<{ ok: true; tipo: "ajuste" | "saldo_inicial"; repetido: boolean } | Falha> {
  const motivo = d.motivo.trim();
  if (!motivo) return falha("motivo_vazio");
  if (motivo.length > LIMITE_TEXTO) return falha("texto_longo");
  if (!Number.isInteger(d.pacotes) || d.pacotes === 0 || Math.abs(d.pacotes) > 100_000) return falha("pacotes_invalidos");
  if (!Number.isInteger(d.placas) || d.placas * d.pacotes < 0 || Math.abs(d.placas) > 3_000_000) {
    return falha("pacotes_invalidos");
  }
  if (!(await medidaAtiva(tx, d.medidaId))) return falha("medida_invalida");

  await travarEstoque(tx, [d.medidaId]);
  const [ja] = await tx
    .select({ tipo: estoqueMovimento.tipo })
    .from(estoqueMovimento)
    .where(eq(estoqueMovimento.id, d.id));
  if (ja) return { ok: true, tipo: ja.tipo === "saldo_inicial" ? "saldo_inicial" : "ajuste", repetido: true };

  const s = await somasDaMedida(tx, d.medidaId);
  if (s.pacotes + d.pacotes < 0 || s.placas + d.placas < 0) return falha("estoque_negativo");
  const tipo = s.movimentos === 0 && d.pacotes > 0 ? "saldo_inicial" : "ajuste";
  await tx.insert(estoqueMovimento).values({
    id: d.id,
    tipo,
    medidaId: d.medidaId,
    pacotes: d.pacotes,
    placas: d.placas,
    usuarioId: autor.usuarioId,
    motivo,
    ocorridoEm: agora,
  });
  await registrarAcao(tx, {
    acao: "estoque.ajustado",
    ator: { tipo: "usuario", usuarioId: autor.usuarioId },
    entidade: "medida",
    entidadeId: String(d.medidaId),
    depois: { tipo, pacotes: d.pacotes, placas: d.placas, motivo, idem: d.id },
    origem: autor.origem,
  });
  await realocarReservas(tx, d.medidaId, { agora });
  await subirVersaoDoSetor(tx, "tes", agora);
  return { ok: true, tipo, repetido: false };
}

async function medidaAtiva(tx: Pick<Tx, "select">, medidaId: number): Promise<boolean> {
  if (!Number.isInteger(medidaId)) return false;
  const [m] = await tx.select({ ativa: medida.ativa }).from(medida).where(eq(medida.id, medidaId));
  return Boolean(m?.ativa);
}

// ---------------------------------------------------------------------------
// Mínimos
// ---------------------------------------------------------------------------

/** Mínimo de cada medida, em pacotes (nulo = sem mínimo). Só grava (e registra) o que mudou. */
export async function definirMinimos(
  tx: Tx,
  porMedida: readonly { medidaId: number; minimo: number | null }[],
  autor: Autor,
): Promise<{ ok: true; alteradas: number } | Falha> {
  for (const m of porMedida) {
    if (m.minimo !== null && (!Number.isInteger(m.minimo) || m.minimo < 0 || m.minimo > 100_000)) {
      return falha("pacotes_invalidos");
    }
  }
  const ids = porMedida.map((m) => m.medidaId);
  if (ids.length === 0) return { ok: true, alteradas: 0 };
  const atuais = await tx
    .select({ id: medida.id, minimo: medida.estoqueMinimoPacotes })
    .from(medida)
    .where(inArray(medida.id, ids))
    .for("update");
  let alteradas = 0;
  for (const m of porMedida) {
    const atual = atuais.find((a) => a.id === m.medidaId);
    if (!atual) return falha("medida_invalida");
    if (atual.minimo === m.minimo) continue;
    await tx.update(medida).set({ estoqueMinimoPacotes: m.minimo }).where(eq(medida.id, m.medidaId));
    await registrarAcao(tx, {
      acao: "estoque.minimo_alterado",
      ator: { tipo: "usuario", usuarioId: autor.usuarioId },
      entidade: "medida",
      entidadeId: String(m.medidaId),
      antes: { estoqueMinimoPacotes: atual.minimo },
      depois: { estoqueMinimoPacotes: m.minimo },
      origem: autor.origem,
    });
    alteradas++;
  }
  return { ok: true, alteradas };
}

// ---------------------------------------------------------------------------
// Ordens de Produção
// ---------------------------------------------------------------------------

export type DadosOP = {
  cliente: string | null;
  medidaId: number;
  pedidos: number;
  /** `AAAA-MM-DD` ou nulo. */
  dataEntrega: string | null;
  observacao: string | null;
};

const textoOuNulo = (t: string | null | undefined) => {
  const limpo = (t ?? "").trim();
  return limpo ? limpo : null;
};

function conferirDados(d: DadosOP): ErroDoEstoque | null {
  if (!Number.isInteger(d.pedidos) || d.pedidos <= 0 || d.pedidos > 100_000) return "pacotes_invalidos";
  if (d.dataEntrega !== null && !/^\d{4}-\d{2}-\d{2}$/.test(d.dataEntrega)) return "data_invalida";
  if ((d.cliente?.length ?? 0) > LIMITE_TEXTO || (d.observacao?.length ?? 0) > LIMITE_TEXTO) return "texto_longo";
  return null;
}

const camposDaOP = (op: OP) => ({
  cliente: op.cliente,
  medidaId: op.medidaId,
  pacotesPedidos: op.pacotesPedidos,
  dataEntrega: op.dataEntrega,
  observacao: op.observacao,
});

/**
 * Nova OP (SCRUM-75 CA5, CA6): próximo número da sequência, evento "criada", `registro_acao` e a reserva
 * automática. `id` é o `idem` do formulário: repetir devolve a mesma OP.
 */
export async function criarOP(
  tx: Tx,
  dados: DadosOP & { id: string },
  autor: Autor,
  agora: Date,
): Promise<{ ok: true; id: string; numero: number; repetido: boolean } | Falha> {
  const d = { ...dados, cliente: textoOuNulo(dados.cliente), observacao: textoOuNulo(dados.observacao) };
  const erro = conferirDados(d);
  if (erro) return falha(erro);
  if (!(await medidaAtiva(tx, d.medidaId))) return falha("medida_invalida");

  await travarEstoque(tx, [d.medidaId]);
  const [ja] = await tx.select({ numero: ordemProducao.numero }).from(ordemProducao).where(eq(ordemProducao.id, d.id));
  if (ja) return { ok: true, id: d.id, numero: ja.numero, repetido: true };

  const [op] = await tx
    .insert(ordemProducao)
    .values({
      id: d.id,
      cliente: d.cliente,
      medidaId: d.medidaId,
      pacotesPedidos: d.pedidos,
      dataEntrega: d.dataEntrega,
      observacao: d.observacao,
      criadaPor: autor.usuarioId,
      criadaEm: agora,
    })
    .returning();
  await tx.insert(opEvento).values({ opId: op.id, tipo: "criada", pacotes: d.pedidos, usuarioId: autor.usuarioId, ocorridoEm: agora });
  await registrarAcao(tx, {
    acao: "op.criada",
    ator: { tipo: "usuario", usuarioId: autor.usuarioId },
    entidade: "ordem_producao",
    entidadeId: op.id,
    depois: { numero: op.numero, ...camposDaOP(op), idem: d.id },
    origem: autor.origem,
  });
  await realocarReservas(tx, d.medidaId, { agora });
  await subirVersaoDoSetor(tx, "tes", agora);
  return { ok: true, id: op.id, numero: op.numero, repetido: false };
}

/**
 * Editar (SCRUM-75 CA7): cliente, entrega, observação, pacotes e medida (só sem expedição). Reduzir o pedido
 * abaixo do atendido libera a diferença; trocar a medida libera tudo e refaz a reserva na medida nova.
 */
export async function editarOP(
  tx: Tx,
  dados: DadosOP & { id: string },
  autor: Autor,
  agora: Date,
): Promise<{ ok: true; mudou: boolean } | Falha> {
  const d = { ...dados, cliente: textoOuNulo(dados.cliente), observacao: textoOuNulo(dados.observacao) };
  const erro = conferirDados(d);
  if (erro) return falha(erro);
  if (!(await medidaAtiva(tx, d.medidaId))) return falha("medida_invalida");
  const [antes] = await tx.select({ medidaId: ordemProducao.medidaId }).from(ordemProducao).where(eq(ordemProducao.id, d.id));
  if (!antes) return falha("nao_encontrada");

  await travarEstoque(tx, [antes.medidaId, d.medidaId]);
  let op = await opParaEscrever(tx, d.id);
  if (!op) return falha("nao_encontrada");
  if (op.estado === "cancelada") return falha("ja_cancelada");
  const erroPedidos = conferirPedidos(d.pedidos, op.pacotesExpedidos);
  if (erroPedidos) return falha(erroPedidos);
  const trocaMedida = d.medidaId !== op.medidaId;
  if (trocaMedida && op.pacotesExpedidos > 0) return falha("medida_com_expedicao");

  const anterior = camposDaOP(op);
  const novo = {
    cliente: d.cliente,
    medidaId: d.medidaId,
    pacotesPedidos: d.pedidos,
    dataEntrega: d.dataEntrega,
    observacao: d.observacao,
  };
  const mudou = diferenca(anterior, novo);
  if (!mudou.depois) return { ok: true, mudou: false };

  const medidaAntiga = op.medidaId;
  const sobra = trocaMedida ? op.pacotesReservados : op.pacotesReservados - Math.max(0, d.pedidos - op.pacotesExpedidos);
  if (sobra > 0) op = await moverReserva(tx, op, -sobra, { agora, usuarioId: autor.usuarioId, motivo: "edicao" });

  const estado: EstadoOP = estadoDaOP({ pedidos: d.pedidos, reservados: op.pacotesReservados, expedidos: op.pacotesExpedidos });
  await tx.update(ordemProducao).set({ ...novo, estado }).where(eq(ordemProducao.id, op.id));
  await tx.insert(opEvento).values({
    opId: op.id,
    tipo: "editada",
    usuarioId: autor.usuarioId,
    detalhe: mudou,
    ocorridoEm: agora,
  });
  await registrarAcao(tx, {
    acao: "op.editada",
    ator: { tipo: "usuario", usuarioId: autor.usuarioId },
    entidade: "ordem_producao",
    entidadeId: op.id,
    ...mudou,
    origem: autor.origem,
  });
  if (trocaMedida) await realocarReservas(tx, medidaAntiga, { agora });
  await realocarReservas(tx, d.medidaId, { agora });
  await subirVersaoDoSetor(tx, "tes", agora);
  return { ok: true, mudou: true };
}

/** Cancelar (SCRUM-75 CA7): só sem expedição; libera toda a reserva, que vai para as outras OP da medida. */
export async function cancelarOP(tx: Tx, id: string, autor: Autor, agora: Date): Promise<{ ok: true } | Falha> {
  const [antes] = await tx.select({ medidaId: ordemProducao.medidaId }).from(ordemProducao).where(eq(ordemProducao.id, id));
  if (!antes) return falha("nao_encontrada");
  await travarEstoque(tx, [antes.medidaId]);
  let op = await opParaEscrever(tx, id);
  if (!op) return falha("nao_encontrada");
  const erro = conferirCancelamento({ estado: op.estado, expedidos: op.pacotesExpedidos });
  if (erro) return falha(erro);

  if (op.pacotesReservados > 0) {
    op = await moverReserva(tx, op, -op.pacotesReservados, { agora, usuarioId: autor.usuarioId, motivo: "cancelamento" });
  }
  await tx.update(ordemProducao).set({ estado: "cancelada", canceladaEm: agora }).where(eq(ordemProducao.id, id));
  await tx.insert(opEvento).values({ opId: id, tipo: "cancelada", usuarioId: autor.usuarioId, ocorridoEm: agora });
  await registrarAcao(tx, {
    acao: "op.cancelada",
    ator: { tipo: "usuario", usuarioId: autor.usuarioId },
    entidade: "ordem_producao",
    entidadeId: id,
    antes: { estado: op.estado },
    depois: { estado: "cancelada" },
    origem: autor.origem,
  });
  await realocarReservas(tx, op.medidaId, { agora });
  await subirVersaoDoSetor(tx, "tes", agora);
  return { ok: true };
}

/** Instante gravado para a expedição: agora, se é hoje; senão o meio-dia (12:00 em São Paulo) daquele dia. */
export function instanteDaExpedicao(dia: string, agora: Date): Date {
  return dia === diaDe(agora) ? agora : new Date(`${dia}T15:00:00Z`);
}

export type DadosExpedicao = {
  /** Id do movimento (o `idem` do formulário). */
  id: string;
  opId: string;
  pacotes: number;
  /** `AAAA-MM-DD`; hoje ou antes. */
  dia: string;
};

/**
 * Expedição (SCRUM-58 CA5, SCRUM-76 CA3, CA4): baixa do físico e do reservado da OP (só o que está reservado),
 * soma nos expedidos, `expedida_em` e evento "expedicao". Parcial permitida.
 */
export async function expedirOP(
  tx: Tx,
  d: DadosExpedicao,
  autor: Autor,
  agora: Date,
): Promise<{ ok: true; repetido: boolean } | Falha> {
  const [antes] = await tx.select({ medidaId: ordemProducao.medidaId }).from(ordemProducao).where(eq(ordemProducao.id, d.opId));
  if (!antes) return falha("nao_encontrada");
  await travarEstoque(tx, [antes.medidaId]);
  const [ja] = await tx.select({ id: estoqueMovimento.id }).from(estoqueMovimento).where(eq(estoqueMovimento.id, d.id));
  if (ja) return { ok: true, repetido: true };
  const op = await opParaEscrever(tx, d.opId);
  if (!op) return falha("nao_encontrada");
  const erro = conferirExpedicao({ estado: op.estado, reservados: op.pacotesReservados }, d.pacotes, d.dia, diaDe(agora));
  if (erro) return falha(erro);
  const s = await somasDaMedida(tx, op.medidaId);
  if (s.pacotes < d.pacotes) return falha("estoque_negativo");

  const em = instanteDaExpedicao(d.dia, agora);
  const placas = Math.min(s.placas, placasDe(d.pacotes, fisicoDe(s)));
  await tx.insert(estoqueMovimento).values({
    id: d.id,
    tipo: "expedicao",
    medidaId: op.medidaId,
    pacotes: -d.pacotes,
    placas: -placas,
    reservado: -d.pacotes,
    opId: op.id,
    usuarioId: autor.usuarioId,
    ocorridoEm: em,
  });
  const expedidaEm = op.expedidaEm && op.expedidaEm > em ? op.expedidaEm : em;
  await tx
    .update(ordemProducao)
    .set({
      pacotesReservados: op.pacotesReservados - d.pacotes,
      pacotesExpedidos: op.pacotesExpedidos + d.pacotes,
      expedidaEm,
    })
    .where(eq(ordemProducao.id, op.id));
  await tx.insert(opEvento).values({
    opId: op.id,
    tipo: "expedicao",
    pacotes: d.pacotes,
    usuarioId: autor.usuarioId,
    detalhe: { dia: d.dia, placas },
    ocorridoEm: em,
  });
  await registrarAcao(tx, {
    acao: "op.expedida",
    ator: { tipo: "usuario", usuarioId: autor.usuarioId },
    entidade: "ordem_producao",
    entidadeId: op.id,
    depois: { pacotes: d.pacotes, placas, dia: d.dia, idem: d.id },
    origem: autor.origem,
  });
  await realocarReservas(tx, op.medidaId, { agora });
  await subirVersaoDoSetor(tx, "tes", agora);
  return { ok: true, repetido: false };
}
