// RH · Pedidos e estoque (SCRUM-58; síntese de dados §3.4): a consulta única da tela — saldos por medida, OP por
// estado, movimentações dos últimos 30 dias (entradas agrupadas por dia, reservas por dia e OP), entradas por dia
// e medida (pacotes por dia, pacotes hoje) e expedido no mês. Os filtros (medida, busca, aba) são aplicados no
// aparelho sobre o resultado, que já vem quebrado por medida.
//
// `lerPedidosEEstoque(db, agora)` é a leitura (PGlite nos testes). `pedidosEEstoque(dia)` é a mesma com `use cache`
// (`cacheLife('minutes')`, tags `estoque` e `op`): o sync do tablet invalida com `revalidateTag(…, 'max')` e as
// Server Actions do RH com `updateTag`. Não confere sessão: quem chama confere.
import { createHash } from "node:crypto";

import { type AnyColumn, and, count, desc, eq, gte, inArray, max, ne, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { TAG_ESTOQUE, TAG_OP } from "../cache/tags";
import { dbLeitura } from "../db/cliente";
import { estoqueMovimento, medida, ordemProducao, usuario } from "../db/schema";
import { placasDe, type SituacaoEstoque, saldo, situacaoDoEstoque } from "../dominio/estoque";
import { atendidosDaOP, type EstadoOP, numeroDaOP } from "../dominio/ordens";
import { diaDe } from "../dominio/tempo";
import type { Leitor } from "./agora";

export type MedidaDoEstoque = {
  id: number;
  comprimentoM: number;
  areaM2: number;
  /** `medida.estoque_minimo_pacotes`; nulo = sem mínimo. */
  minimo: number | null;
  fisico: number;
  reservado: number;
  disponivel: number;
  /** Placas do físico (soma real). */
  placas: number;
  /** Placas do disponível: físico − reservado × média da medida. */
  placasDisponiveis: number;
  movimentos: number;
  situacao: SituacaoEstoque;
  /** Pacotes expedidos no mês de hoje. */
  expedidoNoMes: number;
};

export type OPDoPedido = {
  id: string;
  numero: number;
  /** "OP-00015". */
  codigo: string;
  cliente: string | null;
  medidaId: number;
  pedidos: number;
  reservados: number;
  expedidos: number;
  /** `AAAA-MM-DD`. */
  dataEntrega: string | null;
  observacao: string | null;
  estado: Exclude<EstadoOP, "cancelada">;
  criadaEm: string;
  expedidaEm: string | null;
  /** Placas dos atendidos: as expedidas (gravadas) + os reservados pela média da medida. */
  placas: number;
};

export type TipoMovimentacao = "entrada" | "reserva" | "expedicao" | "ajuste";

export type Movimentacao = {
  id: string;
  tipo: TipoMovimentacao;
  /** Instante (ISO): da última entrada do dia, da reserva mais recente do dia ou do próprio movimento. */
  em: string;
  /** `AAAA-MM-DD`. */
  dia: string;
  /** Entrada agrupada de um dia anterior: a linha mostra só a data. */
  soDia: boolean;
  detalhe: string;
  medidaIds: number[];
  /** Efeito com sinal: entrada/ajuste/expedição no físico; reserva no reservado. */
  pacotes: number;
  opId: string | null;
};

export type EntradaPorDia = { dia: string; medidaId: number; pacotes: number };

export type PedidosEEstoque = {
  /** Hash do resultado: o polling manda `?v=` e recebe `{ mudou: false }` se nada mudou. */
  versao: string;
  /** Hora da leitura (ISO). */
  atualizadoEm: string;
  /** Hoje (`AAAA-MM-DD`, fuso da fábrica). */
  dia: string;
  /** O movimento mais recente (ISO), para o chip "ter 10/11 · 09:45"; nulo sem nenhum. */
  ultimoDadoEm: string | null;
  medidas: MedidaDoEstoque[];
  /** Entradas líquidas por dia e medida, nos 60 dias até hoje. */
  entradasPorDia: EntradaPorDia[];
  /** Hora da última entrada de hoje (ISO), por medida. */
  ultimaEntradaHoje: { medidaId: number; em: string }[];
  /** OP não canceladas: abertas e em produção todas; concluídas, as 200 mais recentes. */
  ops: OPDoPedido[];
  /** Total por estado (as contagens do quadro e das abas); "entregue" = concluída com tudo expedido (fora de "concluida"). */
  contagens: Record<Exclude<EstadoOP, "cancelada"> | "entregue", number>;
  /** Últimos 30 dias, do mais recente ao mais antigo. */
  movimentacoes: Movimentacao[];
};

const DIA_MS = 86_400_000;
const iso = (v: Date | string) => new Date(v).toISOString();
const soma = (coluna: AnyColumn) => sql<number>`coalesce(sum(${coluna}), 0)::int`.mapWith(Number);

/** Primeiro instante do mês de `dia` em São Paulo (UTC−3, sem horário de verão). */
const inicioDoMes = (dia: string) => new Date(`${dia.slice(0, 7)}-01T03:00:00Z`);

export async function lerPedidosEEstoque(db: Leitor, agora: Date): Promise<Omit<PedidosEEstoque, "versao">> {
  const hoje = diaDe(agora);
  const desde60 = new Date(agora.getTime() - 60 * DIA_MS);
  const desde30 = new Date(agora.getTime() - 30 * DIA_MS);
  // Concluída com todos os pacotes expedidos = entregue (só na tela; no banco continua "concluida").
  const entregueSql = sql<boolean>`(${ordemProducao.estado} = 'concluida' and ${ordemProducao.pacotesExpedidos} >= ${ordemProducao.pacotesPedidos})`;
  const hora = sql<Date>`date_trunc('hour', ${estoqueMovimento.ocorridoEm})`;

  const [medidas, somas, expedidos, entradas, ultimo, abertas, concluidas, contagens, outros] = await Promise.all([
    db
      .select({
        id: medida.id,
        comprimentoM: medida.comprimentoM,
        areaM2: medida.areaM2,
        minimo: medida.estoqueMinimoPacotes,
      })
      .from(medida)
      .where(eq(medida.ativa, true))
      .orderBy(medida.ordem),
    db
      .select({
        medidaId: estoqueMovimento.medidaId,
        pacotes: soma(estoqueMovimento.pacotes),
        reservado: soma(estoqueMovimento.reservado),
        placas: soma(estoqueMovimento.placas),
        movimentos: sql<number>`count(*)::int`.mapWith(Number),
      })
      .from(estoqueMovimento)
      .groupBy(estoqueMovimento.medidaId),
    db
      .select({ medidaId: estoqueMovimento.medidaId, pacotes: soma(estoqueMovimento.pacotes) })
      .from(estoqueMovimento)
      .where(and(eq(estoqueMovimento.tipo, "expedicao"), gte(estoqueMovimento.ocorridoEm, inicioDoMes(hoje))))
      .groupBy(estoqueMovimento.medidaId),
    // Por hora (o fuso da fábrica tem deslocamento de horas inteiras): o dia sai no aparelho do servidor.
    db
      .select({
        hora,
        medidaId: estoqueMovimento.medidaId,
        pacotes: soma(estoqueMovimento.pacotes),
        ultimo: max(estoqueMovimento.ocorridoEm),
      })
      .from(estoqueMovimento)
      .where(and(eq(estoqueMovimento.tipo, "entrada"), gte(estoqueMovimento.ocorridoEm, desde60)))
      .groupBy(hora, estoqueMovimento.medidaId),
    db.select({ em: max(estoqueMovimento.ocorridoEm) }).from(estoqueMovimento),
    db
      .select()
      .from(ordemProducao)
      .where(inArray(ordemProducao.estado, ["aberta", "em_producao"])),
    db
      .select()
      .from(ordemProducao)
      .where(eq(ordemProducao.estado, "concluida"))
      .orderBy(desc(ordemProducao.criadaEm))
      .limit(200),
    db
      .select({ estado: ordemProducao.estado, entregue: entregueSql, n: count() })
      .from(ordemProducao)
      .where(ne(ordemProducao.estado, "cancelada"))
      .groupBy(ordemProducao.estado, entregueSql),
    db
      .select({
        id: estoqueMovimento.id,
        tipo: estoqueMovimento.tipo,
        medidaId: estoqueMovimento.medidaId,
        pacotes: estoqueMovimento.pacotes,
        placas: estoqueMovimento.placas,
        reservado: estoqueMovimento.reservado,
        opId: estoqueMovimento.opId,
        motivo: estoqueMovimento.motivo,
        em: estoqueMovimento.ocorridoEm,
        numero: ordemProducao.numero,
        cliente: ordemProducao.cliente,
        quem: usuario.nome,
      })
      .from(estoqueMovimento)
      .leftJoin(ordemProducao, eq(ordemProducao.id, estoqueMovimento.opId))
      .leftJoin(usuario, eq(usuario.id, estoqueMovimento.usuarioId))
      .where(and(ne(estoqueMovimento.tipo, "entrada"), gte(estoqueMovimento.ocorridoEm, desde30))),
  ]);

  // Saldos por medida.
  const porMedida = medidas.map((m): MedidaDoEstoque => {
    const s = somas.find((x) => x.medidaId === m.id) ?? { pacotes: 0, reservado: 0, placas: 0, movimentos: 0 };
    const sal = saldo(s);
    const placasReservadas = Math.min(sal.placas, placasDe(sal.reservado, sal));
    return {
      id: m.id,
      comprimentoM: Number(m.comprimentoM),
      areaM2: Number(m.areaM2),
      minimo: m.minimo,
      fisico: sal.fisico,
      reservado: sal.reservado,
      disponivel: sal.disponivel,
      placas: sal.placas,
      placasDisponiveis: Math.max(0, sal.placas - placasReservadas),
      movimentos: s.movimentos,
      situacao: situacaoDoEstoque({ movimentos: s.movimentos, disponivel: sal.disponivel, minimo: m.minimo }),
      expedidoNoMes: -(expedidos.find((x) => x.medidaId === m.id)?.pacotes ?? 0),
    };
  });

  // Entradas por dia e medida; a última de hoje.
  const entradasPorDia = new Map<string, EntradaPorDia & { ultimo: number }>();
  for (const e of entradas) {
    const dia = diaDe(new Date(e.hora));
    const chave = `${dia}|${e.medidaId}`;
    const atual = entradasPorDia.get(chave) ?? { dia, medidaId: e.medidaId, pacotes: 0, ultimo: 0 };
    atual.pacotes += e.pacotes;
    atual.ultimo = Math.max(atual.ultimo, e.ultimo ? new Date(e.ultimo).getTime() : 0);
    entradasPorDia.set(chave, atual);
  }
  const listaEntradas = [...entradasPorDia.values()].sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : a.medidaId - b.medidaId));

  // OP.
  const medidaPorId = new Map(porMedida.map((m) => [m.id, m]));
  const ops = [...abertas, ...concluidas].map(
    (o): OPDoPedido => ({
      id: o.id,
      numero: o.numero,
      codigo: numeroDaOP(o.numero),
      cliente: o.cliente,
      medidaId: o.medidaId,
      pedidos: o.pacotesPedidos,
      reservados: o.pacotesReservados,
      expedidos: o.pacotesExpedidos,
      dataEntrega: o.dataEntrega,
      observacao: o.observacao,
      estado: o.estado as OPDoPedido["estado"],
      criadaEm: iso(o.criadaEm),
      expedidaEm: o.expedidaEm ? iso(o.expedidaEm) : null,
      placas: 0,
    }),
  );
  // Placas expedidas (gravadas no razão) por OP.
  const placasExpedidas = new Map<string, number>();
  for (const x of outros) {
    if (x.tipo === "expedicao" && x.opId) placasExpedidas.set(x.opId, (placasExpedidas.get(x.opId) ?? 0) - x.placas);
  }
  for (const op of ops) {
    const m = medidaPorId.get(op.medidaId);
    const expedidas = placasExpedidas.get(op.id) ?? placasDe(op.expedidos, { fisico: 0, placas: 0 });
    op.placas = expedidas + (m ? placasDe(op.reservados, m) : placasDe(op.reservados, { fisico: 0, placas: 0 }));
    // Sem nada atendido não há placa.
    if (atendidosDaOP(op) === 0) op.placas = 0;
  }
  const contagem = { aberta: 0, em_producao: 0, concluida: 0, entregue: 0 };
  for (const c of contagens) {
    if (c.estado === "cancelada") continue;
    contagem[c.entregue === true || String(c.entregue) === "true" ? "entregue" : c.estado] += Number(c.n);
  }

  return {
    atualizadoEm: agora.toISOString(),
    dia: hoje,
    ultimoDadoEm: ultimo[0]?.em ? iso(ultimo[0].em) : null,
    medidas: porMedida,
    entradasPorDia: listaEntradas.map((e) => ({ dia: e.dia, medidaId: e.medidaId, pacotes: e.pacotes })),
    ultimaEntradaHoje: listaEntradas
      .filter((e) => e.dia === hoje && e.ultimo > 0)
      .map((e) => ({ medidaId: e.medidaId, em: new Date(e.ultimo).toISOString() })),
    ops,
    contagens: contagem,
    movimentacoes: montarMovimentacoes(
      listaEntradas.filter((e) => e.dia >= diaDe(desde30)),
      outros.map((x) => ({ ...x, em: new Date(x.em) })),
      hoje,
    ),
  };
}

type Outro = {
  id: string;
  tipo: "reserva" | "liberacao" | "expedicao" | "ajuste" | "saldo_inicial" | "entrada";
  medidaId: number;
  pacotes: number;
  reservado: number;
  opId: string | null;
  motivo: string | null;
  em: Date;
  numero: number | null;
  quem: string | null;
};

/**
 * As linhas do bloco Movimentações (SCRUM-76): entradas agrupadas por dia (o "−1 pacote" entra no total do dia),
 * reserva e liberação agrupadas por dia e OP (saldo do dia; saldo 0 some), expedição e ajuste uma linha cada.
 */
export function montarMovimentacoes(
  entradas: readonly (EntradaPorDia & { ultimo: number })[],
  outros: readonly Outro[],
  hoje: string,
): Movimentacao[] {
  const linhas: Movimentacao[] = [];
  const porDia = new Map<string, { pacotes: number; medidas: Set<number>; ultimo: number }>();
  for (const e of entradas) {
    const d = porDia.get(e.dia) ?? { pacotes: 0, medidas: new Set<number>(), ultimo: 0 };
    d.pacotes += e.pacotes;
    if (e.pacotes !== 0) d.medidas.add(e.medidaId);
    d.ultimo = Math.max(d.ultimo, e.ultimo);
    porDia.set(e.dia, d);
  }
  for (const [dia, d] of porDia) {
    if (d.pacotes === 0 && d.medidas.size === 0) continue;
    const ehHoje = dia === hoje;
    linhas.push({
      id: `entrada-${dia}`,
      tipo: "entrada",
      em: new Date(d.ultimo || Date.parse(`${dia}T15:00:00Z`)).toISOString(),
      dia,
      soDia: !ehHoje,
      detalhe: ehHoje ? "Pacotes finalizados · Tablet Teste/Embalagem" : "Pacotes finalizados no dia",
      medidaIds: [...d.medidas].sort((a, b) => a - b),
      pacotes: d.pacotes,
      opId: null,
    });
  }

  const reservas = new Map<string, { op: Outro; total: number; ultimo: Date }>();
  for (const x of outros) {
    const dia = diaDe(x.em);
    if (x.tipo === "reserva" || x.tipo === "liberacao") {
      const chave = `${dia}|${x.opId}`;
      const r = reservas.get(chave) ?? { op: x, total: 0, ultimo: x.em };
      r.total += x.reservado;
      if (x.em > r.ultimo) r.ultimo = x.em;
      reservas.set(chave, r);
    } else if (x.tipo === "expedicao") {
      linhas.push({
        id: x.id,
        tipo: "expedicao",
        em: x.em.toISOString(),
        dia,
        soDia: false,
        detalhe: `Saída da ${x.numero ? numeroDaOP(x.numero) : "OP"} para o cliente`,
        medidaIds: [x.medidaId],
        pacotes: x.pacotes,
        opId: x.opId,
      });
    } else if (x.tipo === "ajuste" || x.tipo === "saldo_inicial") {
      linhas.push({
        id: x.id,
        tipo: "ajuste",
        em: x.em.toISOString(),
        dia,
        soDia: false,
        detalhe: `${x.quem ?? "RH"} · ${x.motivo ?? ""}`,
        medidaIds: [x.medidaId],
        pacotes: x.pacotes,
        opId: null,
      });
    }
  }
  for (const [chave, r] of reservas) {
    if (r.total === 0) continue;
    const codigo = r.op.numero ? numeroDaOP(r.op.numero) : "OP";
    linhas.push({
      id: `reserva-${chave}`,
      tipo: "reserva",
      em: r.ultimo.toISOString(),
      dia: chave.split("|")[0],
      soDia: false,
      detalhe: r.total > 0 ? `Separado para ${codigo}` : `Liberado da ${codigo}`,
      medidaIds: [r.op.medidaId],
      pacotes: r.total,
      opId: r.op.opId,
    });
  }
  return linhas.sort((a, b) => (a.em < b.em ? 1 : a.em > b.em ? -1 : a.id < b.id ? -1 : 1));
}

/** A leitura com a versão (hash do conteúdo, sem a hora da leitura). */
export async function pedidosEEstoqueDe(db: Leitor, agora: Date): Promise<PedidosEEstoque> {
  const dados = await lerPedidosEEstoque(db, agora);
  // A hora da leitura fica de fora (JSON.stringify ignora `undefined`).
  const versao = createHash("sha1").update(JSON.stringify({ ...dados, atualizadoEm: undefined })).digest("base64url").slice(0, 16);
  return { versao, ...dados };
}

/** A consulta da tela, em cache por minutos e invalidada pelas tags `estoque` e `op`. `dia` entra na chave. */
export async function pedidosEEstoque(dia: string): Promise<PedidosEEstoque> {
  "use cache";
  cacheLife("minutes");
  cacheTag(TAG_ESTOQUE, TAG_OP);
  void dia;
  return pedidosEEstoqueDe(dbLeitura(), new Date());
}

/** Para o polling: `{ mudou: false }` quando `v` é a versão atual. */
export async function pedidosEEstoqueSeMudou(v: string | null): Promise<PedidosEEstoque | { mudou: false }> {
  const dados = await pedidosEEstoque(diaDe(new Date()));
  return v && v === dados.versao ? { mudou: false } : dados;
}
