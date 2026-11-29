// Escritas do painel de Mesas e da gaveta de Operadoras (SCRUM-53, SCRUM-55): `POST /api/tablet/montagem`.
// Porta de escrita como `aplicarOperacao`: recebe o `tx` (Neon na rota, PGlite no teste) e não importa o Next.
// Cada ação roda numa transação com a linha do setor `mon` travada: sobe `setor_estado.versao`, grava
// `registro_acao` (ator tablet) e fica em `operacao_tablet` pelo `id` do aparelho (o mesmo `id` duas vezes
// aplica uma vez só). Uma regra que recusa lança `AcaoRecusada` e nada fica gravado.
// O "−1" da mesa continua pelo sync (`registro` ajuste com `mesaId`).
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";

import { type Ator, registrarAcao } from "../auditoria/registrar-acao";
import type { Banco, Tx } from "../auth/banco";
import { medida, mesa, operacaoTablet, operadora, registroProducao } from "../db/schema";
import { type AcaoMontagem, acaoMontagem, type ErroMontagem, type RespostaMontagem } from "../validacao/montagem";
import { abrirJornada } from "./jornada";
import { marcarMudanca, travarSetor, versaoAtual, versaoDoSetor } from "./setor-estado";
import { diaDe } from "./tempo";

export class AcaoRecusada extends Error {
  readonly erro: ErroMontagem;
  constructor(erro: ErroMontagem) {
    super(`Ação da Montagem recusada (${erro}).`);
    this.name = "AcaoRecusada";
    this.erro = erro;
  }
}

function recusar(erro: ErroMontagem): never {
  throw new AcaoRecusada(erro);
}

export type ContextoMontagem = {
  tabletId: string;
  vinculoId: string;
  /** Hora do servidor. */
  agora: Date;
};

type Mesa = typeof mesa.$inferSelect;

async function mesaAtiva(tx: Tx, id: string): Promise<Mesa> {
  const [m] = await tx.select().from(mesa).where(eq(mesa.id, id)).for("update");
  if (!m || !m.ativa) recusar("nao_encontrado");
  return m!;
}

/** Placas de hoje na mesa (todas as operadoras e naturezas): o "Placas hoje" do painel. */
async function placasDeHojeNaMesa(tx: Tx, mesaId: string, dia: string): Promise<number> {
  const [linha] = await tx
    .select({ n: sql<number>`coalesce(sum(${registroProducao.placas}), 0)::int`.mapWith(Number) })
    .from(registroProducao)
    .where(and(eq(registroProducao.setorId, "mon"), eq(registroProducao.mesaId, mesaId), eq(registroProducao.dia, dia)));
  return linha?.n ?? 0;
}

/**
 * Aplica uma ação já validada dentro de `tx` (com o setor `mon` travado por quem chama). Devolve se
 * mudou alguma coisa (sem mudança, a versão não sobe). Lança `AcaoRecusada`.
 */
export async function aplicarAcaoMontagem(tx: Tx, a: AcaoMontagem, ctx: ContextoMontagem): Promise<boolean> {
  const ator: Ator = { tipo: "tablet", tabletId: ctx.tabletId };
  const agora = ctx.agora;

  switch (a.acao) {
    case "mesa.operadora": {
      const m = await mesaAtiva(tx, a.mesaId);
      if (a.operadoraId !== null) {
        const [o] = await tx.select().from(operadora).where(eq(operadora.id, a.operadoraId));
        if (!o || !o.ativa) recusar("nao_encontrado");
      }
      if (m.operadoraId === a.operadoraId) return false;
      await tx.update(mesa).set({ operadoraId: a.operadoraId, configAlteradaEm: agora }).where(eq(mesa.id, m.id));
      await registrarAcao(tx, {
        acao: "mesa.operadora_alterada",
        ator,
        entidade: "mesa",
        entidadeId: m.id,
        antes: { numero: m.numero, operadora_id: m.operadoraId },
        depois: { numero: m.numero, operadora_id: a.operadoraId },
      });
      return true;
    }

    case "mesa.medida": {
      const m = await mesaAtiva(tx, a.mesaId);
      if (a.medidaId !== null) {
        const [md] = await tx.select().from(medida).where(eq(medida.id, a.medidaId));
        if (!md || !md.ativa) recusar("nao_encontrado");
      }
      if (m.medidaId === a.medidaId) return false;
      await tx.update(mesa).set({ medidaId: a.medidaId, configAlteradaEm: agora }).where(eq(mesa.id, m.id));
      await registrarAcao(tx, {
        acao: "mesa.medida_alterada",
        ator,
        entidade: "mesa",
        entidadeId: m.id,
        antes: { numero: m.numero, medida_id: m.medidaId },
        depois: { numero: m.numero, medida_id: a.medidaId },
      });
      return true;
    }

    case "mesa.criar": {
      // O id vem do aparelho: o segundo clique acha a mesa e não cria outra.
      const [ja] = await tx.select({ id: mesa.id }).from(mesa).where(eq(mesa.id, a.mesaId));
      if (ja) return false;
      // Número = maior + 1 (inclusive de mesa desativada: o número é único), com o setor travado.
      const [{ n }] = await tx
        .select({ n: sql<number>`coalesce(max(${mesa.numero}), 0)::int`.mapWith(Number) })
        .from(mesa);
      const numero = n + 1;
      await tx.insert(mesa).values({ id: a.mesaId, numero, configAlteradaEm: agora });
      await registrarAcao(tx, {
        acao: "mesa.criada",
        ator,
        entidade: "mesa",
        entidadeId: a.mesaId,
        depois: { numero, operadora_id: null, medida_id: null },
      });
      return true;
    }

    case "mesa.corrigir": {
      const m = await mesaAtiva(tx, a.mesaId);
      const dia = diaDe(agora);
      const atual = await placasDeHojeNaMesa(tx, m.id, dia);
      const diferenca = a.quantidade - atual;
      if (diferenca === 0) return false;
      if (!m.operadoraId || m.medidaId === null) recusar("mesa_sem_configuracao");

      // A diferença entra como ajuste do tablet (±N) na operadora e na medida atuais da mesa.
      // `correcao_registro` exige usuário (é do RH, SCRUM-73): o motivo fica no `registro_acao`.
      const j = await abrirJornada(tx, { setorId: "mon", dia, em: agora, hoje: dia, registro: true, ator });
      const registroId = randomUUID();
      await tx.insert(registroProducao).values({
        id: registroId,
        setorId: "mon",
        dia,
        jornadaId: j.id,
        tipo: "mon_placa",
        natureza: "ajuste",
        quantidade: diferenca,
        placas: diferenca,
        ciclos: 0,
        medidaId: m.medidaId!,
        mesaId: m.id,
        operadoraId: m.operadoraId,
        origem: "tablet",
        tabletId: ctx.tabletId,
        ocorridoEm: agora,
        recebidoEm: agora,
      });
      await registrarAcao(tx, {
        acao: "registro.corrigido",
        ator,
        entidade: "registro_producao",
        entidadeId: registroId,
        antes: { mesa: m.numero, dia, quantidade: atual },
        depois: {
          mesa: m.numero,
          dia,
          quantidade: a.quantidade,
          diferenca,
          motivo: a.motivo,
          operadora_id: m.operadoraId,
          medida_id: m.medidaId,
        },
      });
      return true;
    }

    case "operadora.criar": {
      const [ja] = await tx.select({ id: operadora.id }).from(operadora).where(eq(operadora.id, a.operadoraId));
      if (ja) return false;
      const [igual] = await tx
        .select({ id: operadora.id })
        .from(operadora)
        .where(and(eq(operadora.ativa, true), sql`lower(${operadora.nome}) = lower(${a.nome})`));
      if (igual) recusar("nome_repetido");
      await tx.insert(operadora).values({ id: a.operadoraId, nome: a.nome, criadaEm: agora });
      await registrarAcao(tx, {
        acao: "operadora.criada",
        ator,
        entidade: "operadora",
        entidadeId: a.operadoraId,
        depois: { nome: a.nome, ativa: true },
      });
      return true;
    }

    case "operadora.remover": {
      const [o] = await tx.select().from(operadora).where(eq(operadora.id, a.operadoraId)).for("update");
      if (!o) recusar("nao_encontrado");
      if (!o!.ativa) return false;
      const soltas = await tx
        .update(mesa)
        .set({ operadoraId: null, configAlteradaEm: agora })
        .where(eq(mesa.operadoraId, o!.id))
        .returning({ numero: mesa.numero });
      await tx.update(operadora).set({ ativa: false, desativadaEm: agora }).where(eq(operadora.id, o!.id));
      await registrarAcao(tx, {
        acao: "operadora.removida",
        ator,
        entidade: "operadora",
        entidadeId: o!.id,
        antes: { nome: o!.nome, ativa: true, mesas: soltas.map((s) => s.numero).toSorted((x, y) => x - y) },
        depois: { ativa: false, mesas: [] },
      });
      return true;
    }
  }
}

export type PedidoMontagem = {
  /** O corpo JSON como chegou. */
  corpo: unknown;
  /** O tablet já conferido pela rota (vinculado ao setor `mon`). */
  tabletId: string;
  vinculoId: string;
  agora?: Date;
};

export type SaidaMontagem = { status: 200 | 400 | 404 | 409; corpo: RespostaMontagem };

const STATUS: Record<ErroMontagem, 400 | 404 | 409> = {
  dado_invalido: 400,
  nao_encontrado: 404,
  nome_repetido: 409,
  mesa_sem_configuracao: 409,
};

/**
 * Valida o corpo e aplica a ação numa transação: trava o setor, confere a idempotência pelo `id`
 * (`operacao_tablet`), aplica, sobe a versão da Montagem e devolve a versão nova. Recusa = nada gravado.
 */
export async function executarAcaoMontagem(banco: Banco, pedido: PedidoMontagem): Promise<SaidaMontagem> {
  const agora = pedido.agora ?? new Date();
  const lido = acaoMontagem.safeParse(pedido.corpo);
  if (!lido.success) return { status: 400, corpo: { ok: false, erro: "dado_invalido" } };
  const a = lido.data;
  const ctx: ContextoMontagem = { tabletId: pedido.tabletId, vinculoId: pedido.vinculoId, agora };

  try {
    const versao = await banco(async (tx) => {
      await travarSetor(tx, "mon");
      const [novo] = await tx
        .insert(operacaoTablet)
        .values({
          id: a.id,
          tabletId: ctx.tabletId,
          vinculoId: ctx.vinculoId,
          setorId: "mon",
          tipo: a.acao,
          ocorridoEm: agora,
          recebidoEm: agora,
          resultado: "aplicada",
          payload: pedido.corpo as object,
        })
        .onConflictDoNothing({ target: operacaoTablet.id })
        .returning({ id: operacaoTablet.id });
      // Mesmo `id` já aplicado (clique duplo, reenvio): não aplica de novo.
      if (novo && (await aplicarAcaoMontagem(tx, a, ctx))) await marcarMudanca(tx, "mon", { agora });
      return versaoAtual(tx, "mon");
    });
    return { status: 200, corpo: { ok: true, versao: versaoDoSetor(diaDe(agora), versao) } };
  } catch (erro) {
    if (erro instanceof AcaoRecusada) return { status: STATUS[erro.erro], corpo: { ok: false, erro: erro.erro } };
    throw erro;
  }
}
