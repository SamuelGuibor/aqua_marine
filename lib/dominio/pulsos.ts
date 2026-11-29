// Pulsos dos botões ESP32 (SCRUM-88): o que `POST /api/pulsos` e `POST /api/pulsos/heartbeat` fazem.
// Recebe o banco de fora (Neon na rota, PGlite no teste) e não importa o Next.
//
// Cada pulso roda numa transação com a linha da Montagem travada, em ordem do aperto:
//   já recebido (botão, ligação, sequência) → `duplicado`, nada muda;
//   apertado enquanto o botão estava desativado → `botao_inativo`, guardado e ignorado, mesmo que chegue depois;
//   a menos de 300 ms do anterior           → `rapido_demais`, guardado e ignorado;
//   mesa sem operadora ou sem medida        → `mesa_pendente`, guardado, só atualiza o "último pulso";
//   senão                                   → "+1" na mesa pela porta única de escrita (`aplicarOperacao`).
// A hora do pulso é a do aperto: a chegada menos o atraso informado pelo botão.
import { createHash } from "node:crypto";
import { and, asc, eq, gt, inArray, lt, sql } from "drizzle-orm";

import { exigirBotao, mesaPronta, type BotaoAutenticado, type MotivoBotaoRecusado } from "../auth/botao";
import type { Banco, Tx } from "../auth/banco";
import { botaoEsp32, pulsoEsp32, registroAcao } from "../db/schema";
import {
  heartbeat,
  lotePulsos,
  type Pulso,
  pulso,
  type RespostaHeartbeat,
  type RespostaPulsos,
  type ResultadoDoPulso,
} from "../validacao/pulsos";
import { aplicarOperacao } from "./aplicar-operacao";
import { subirVersaoDoSetor, travarSetor } from "./setor-estado";

/** Limite de segurança contra botão travado ou em curto: no máximo 1 pulso aceito a cada 300 ms por botão. */
export const INTERVALO_MINIMO_MS = 300;

export type PedidoDoBotao = {
  /** Token do `Authorization: Bearer`. */
  token: string | null;
  /** O corpo JSON como chegou. */
  corpo: unknown;
  /** `segredoDosPulsos()`; nulo = servidor mal configurado. */
  segredo: string | null;
  /** Hora de chegada da chamada. */
  agora?: Date;
};

export type ErroDosPulsos = MotivoBotaoRecusado | "dado_invalido" | "servidor_sem_segredo";

type Recusa = { status: 400 | 401 | 503; corpo: { erro: ErroDosPulsos }; invalidar: string[] };

export type SaidaPulsos = { status: 200; corpo: RespostaPulsos; invalidar: string[] } | Recusa;
export type SaidaHeartbeat = { status: 200; corpo: RespostaHeartbeat; invalidar: string[] } | Recusa;

const recusa = (status: Recusa["status"], erro: ErroDosPulsos, invalidar: string[] = []): Recusa => ({
  status,
  corpo: { erro },
  invalidar,
});

/** O cadastro mudou no meio do lote (token novo ou botão desativado): para ali e responde 401. */
class AcessoPerdido extends Error {
  readonly erro: MotivoBotaoRecusado;
  constructor(erro: MotivoBotaoRecusado) {
    super(`Botão recusado (${erro}).`);
    this.erro = erro;
  }
}

/**
 * Id do `registro_producao` de um pulso, sempre o mesmo para (botão, ligação, sequência): o mesmo aperto não
 * vira duas placas nem que o controle de repetição falhe. UUID versão 8 (bytes do SHA-256).
 */
export function idDoRegistroDoPulso(botaoId: string, bootId: number, seq: number): string {
  const b = createHash("sha256").update(`pulso:${botaoId}:${bootId}:${seq}`).digest().subarray(0, 16);
  b[6] = (b[6] & 0x0f) | 0x80;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Autenticação das duas rotas: sem token, 401; sem segredo no servidor, 503. */
async function autenticar(banco: Banco, { token, segredo }: PedidoDoBotao) {
  if (!token) return recusa(401, "token_invalido");
  if (!segredo) return recusa(503, "servidor_sem_segredo");
  return { token, segredo, acesso: await banco((tx) => exigirBotao(tx, token, segredo)) };
}

const horaDoAperto = (p: Pulso, agora: Date) => new Date(agora.getTime() - p.atraso_ms);

/** Marca o "último pulso" do botão (o mais recente vence). */
async function marcarUltimoPulso(tx: Tx, botaoId: string, em: Date): Promise<void> {
  const iso = em.toISOString();
  await tx
    .update(botaoEsp32)
    .set({ ultimoPulsoEm: sql`greatest(coalesce(${botaoEsp32.ultimoPulsoEm}, ${iso}::timestamptz), ${iso}::timestamptz)` })
    .where(eq(botaoEsp32.id, botaoId));
}

/**
 * Passa do limite? Compara a hora do aperto com a dos pulsos já aceitos deste botão. A hora calculada aqui é
 * chegada − atraso, e uma chamada lenta "aproxima" dois apertos legítimos de chamadas diferentes: com
 * `desde_anterior_ms` (medido no aparelho, sem a rede no meio) a comparação fica só entre os pulsos desta mesma
 * chamada, onde a hora calculada não distorce, e a própria medida não pode ser menor que o limite.
 */
async function rapidoDemais(tx: Tx, botaoId: string, p: Pulso, em: Date, agora: Date): Promise<boolean> {
  const medido = p.desde_anterior_ms ?? null;
  if (medido !== null && medido < INTERVALO_MINIMO_MS) return true;
  const [perto] = await tx
    .select({ id: pulsoEsp32.id })
    .from(pulsoEsp32)
    .where(
      and(
        eq(pulsoEsp32.botaoId, botaoId),
        inArray(pulsoEsp32.resultado, ["contou", "mesa_pendente"]),
        gt(pulsoEsp32.ocorridoEm, new Date(em.getTime() - INTERVALO_MINIMO_MS)),
        lt(pulsoEsp32.ocorridoEm, new Date(em.getTime() + INTERVALO_MINIMO_MS)),
        medido === null ? undefined : eq(pulsoEsp32.recebidoEm, agora),
      ),
    )
    .limit(1);
  return Boolean(perto);
}

/** Um intervalo em que o botão esteve desativado e já foi reativado. */
type Desativacao = { de: number; ate: number };

/**
 * Quando o botão esteve desativado, pelo registro de ações (gravado na mesma transação de cada mudança). O aparelho
 * guarda os apertos enquanto é recusado e manda depois de reativado: os desse intervalo não contam.
 */
async function desativacoes(tx: Pick<Tx, "select">, botaoId: string): Promise<Desativacao[]> {
  const acoes = await tx
    .select({ acao: registroAcao.acao, em: registroAcao.ocorridoEm })
    .from(registroAcao)
    .where(
      and(
        eq(registroAcao.entidade, "botao_esp32"),
        eq(registroAcao.entidadeId, botaoId),
        inArray(registroAcao.acao, ["botao.desativado", "botao.reativado"]),
      ),
    )
    .orderBy(asc(registroAcao.id));
  const intervalos: Desativacao[] = [];
  let de: number | null = null;
  for (const a of acoes) {
    if (a.acao === "botao.desativado") de = a.em.getTime();
    else if (de !== null) {
      intervalos.push({ de, ate: a.em.getTime() });
      de = null;
    }
  }
  return intervalos;
}

type Aplicado = { resultado: Exclude<ResultadoDoPulso, "invalido">; invalidar: string[] };

async function aplicarPulso(
  tx: Tx,
  botao: BotaoAutenticado,
  p: Pulso,
  agora: Date,
  desativado: readonly Desativacao[],
): Promise<Aplicado> {
  const [ja] = await tx
    .select({ id: pulsoEsp32.id })
    .from(pulsoEsp32)
    .where(and(eq(pulsoEsp32.botaoId, botao.id), eq(pulsoEsp32.bootId, p.boot_id), eq(pulsoEsp32.seq, p.seq)));
  if (ja) return { resultado: "duplicado", invalidar: [] };

  const em = horaDoAperto(p, agora);
  const linha = {
    botaoId: botao.id,
    bootId: p.boot_id,
    seq: p.seq,
    ocorridoEm: em,
    recebidoEm: agora,
    mesaId: botao.mesa?.id ?? null,
  };

  if (desativado.some((d) => em.getTime() >= d.de && em.getTime() < d.ate)) {
    await tx.insert(pulsoEsp32).values({ ...linha, resultado: "botao_inativo" });
    return { resultado: "botao_inativo", invalidar: [] };
  }

  if (await rapidoDemais(tx, botao.id, p, em, agora)) {
    await tx.insert(pulsoEsp32).values({ ...linha, resultado: "rapido_demais" });
    return { resultado: "rapido_demais", invalidar: [] };
  }

  const m = botao.mesa;
  if (!mesaPronta(m)) {
    await tx.insert(pulsoEsp32).values({ ...linha, resultado: "mesa_pendente" });
    await marcarUltimoPulso(tx, botao.id, em);
    // Não conta placa, mas o "último pulso" da mesa mudou: as telas precisam ler de novo.
    if (m) await subirVersaoDoSetor(tx, "mon", agora);
    return { resultado: "mesa_pendente", invalidar: [] };
  }

  const registroId = idDoRegistroDoPulso(botao.id, p.boot_id, p.seq);
  const aplicada = await aplicarOperacao(
    tx,
    {
      id: registroId,
      seq: p.seq,
      setor: "mon",
      ocorridoEm: em.toISOString(),
      tipo: "registro",
      dados: {
        registroId,
        tipoRegistro: "mon_placa",
        quantidade: 1,
        natureza: "toque",
        medidaId: m.medidaId,
        mesaId: m.id,
      },
    },
    {
      setorId: "mon",
      tabletId: null,
      botaoId: botao.id,
      agora,
      ocorridoEm: em,
      desvioMs: null,
      rejeitados: new Set(),
    },
  );
  await tx.insert(pulsoEsp32).values({ ...linha, resultado: "contou", registroId });
  await marcarUltimoPulso(tx, botao.id, em);
  return { resultado: "contou", invalidar: aplicada.invalidar };
}

/** Os pulsos de um botão desativado ficam guardados e não contam, nem depois de reativar (o reenvio é repetido). */
async function guardarDeInativo(tx: Tx, botao: BotaoAutenticado, pulsos: readonly Pulso[], agora: Date) {
  if (pulsos.length === 0) return;
  await tx
    .insert(pulsoEsp32)
    .values(
      pulsos.map((p) => ({
        botaoId: botao.id,
        bootId: p.boot_id,
        seq: p.seq,
        ocorridoEm: horaDoAperto(p, agora),
        recebidoEm: agora,
        mesaId: botao.mesa?.id ?? null,
        resultado: "botao_inativo" as const,
      })),
    )
    .onConflictDoNothing();
}

const numeroOuNulo = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export async function receberPulsos(banco: Banco, pedido: PedidoDoBotao): Promise<SaidaPulsos> {
  const agora = pedido.agora ?? new Date();
  const auth = await autenticar(banco, pedido);
  if ("status" in auth) return auth;
  const { token, segredo, acesso } = auth;

  const lote = lotePulsos.safeParse(pedido.corpo);
  if (!acesso.ok) {
    if (acesso.botao && lote.success) {
      const validos = lote.data.flatMap((bruto) => pulso.safeParse(bruto).data ?? []);
      await banco((tx) => guardarDeInativo(tx, acesso.botao!, validos, agora));
    }
    return recusa(401, acesso.erro);
  }
  if (!lote.success) return recusa(400, "dado_invalido");

  const resultados: RespostaPulsos["resultados"] = [];
  const validos: { pos: number; p: Pulso }[] = [];
  for (const [pos, bruto] of lote.data.entries()) {
    const lido = pulso.safeParse(bruto);
    if (lido.success) {
      validos.push({ pos, p: lido.data });
      continue;
    }
    const b = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
    resultados[pos] = { boot_id: numeroOuNulo(b.boot_id), seq: numeroOuNulo(b.seq), resultado: "invalido" };
  }
  // Do aperto mais antigo para o mais novo: a parada e o limite de 300 ms dependem da ordem.
  validos.sort((a, b) => b.p.atraso_ms - a.p.atraso_ms || a.p.seq - b.p.seq);

  const invalidar = new Set<string>();
  const desativado = await banco((tx) => desativacoes(tx, acesso.botao.id));
  try {
    for (const { pos, p } of validos) {
      const aplicado = await banco(async (tx) => {
        await travarSetor(tx, "mon");
        // Relê com o setor travado: a mesa, a operadora e a medida são as vigentes agora.
        const atual = await exigirBotao(tx, token, segredo);
        if (!atual.ok) throw new AcessoPerdido(atual.erro);
        return aplicarPulso(tx, atual.botao, p, agora, desativado);
      });
      for (const tag of aplicado.invalidar) invalidar.add(tag);
      resultados[pos] = { boot_id: p.boot_id, seq: p.seq, resultado: aplicado.resultado };
    }
  } catch (erro) {
    if (erro instanceof AcessoPerdido) return recusa(401, erro.erro, [...invalidar]);
    throw erro;
  }

  return {
    status: 200,
    corpo: { ok: true, agoraServidor: agora.toISOString(), resultados },
    invalidar: [...invalidar],
  };
}

/** Sinal de vida: grava a hora, a versão do firmware e a força do sinal. Não cria pulso. */
export async function receberHeartbeat(banco: Banco, pedido: PedidoDoBotao): Promise<SaidaHeartbeat> {
  const agora = pedido.agora ?? new Date();
  const auth = await autenticar(banco, pedido);
  if ("status" in auth) return auth;
  const { acesso } = auth;
  if (!acesso.ok) return recusa(401, acesso.erro);

  const lido = heartbeat.safeParse(pedido.corpo);
  if (!lido.success) return recusa(400, "dado_invalido");

  const { botao } = acesso;
  await banco((tx) =>
    tx
      .update(botaoEsp32)
      .set({
        ultimoHeartbeatEm: agora,
        ...(lido.data.firmware === undefined ? {} : { firmware: lido.data.firmware }),
        ...(lido.data.rssi === undefined ? {} : { rssi: lido.data.rssi }),
      })
      .where(eq(botaoEsp32.id, botao.id)),
  );
  return {
    status: 200,
    corpo: {
      ok: true,
      agoraServidor: agora.toISOString(),
      botao: { nome: botao.nome, mesa: botao.mesa?.numero ?? null, mesaPronta: mesaPronta(botao.mesa) },
    },
    invalidar: [],
  };
}
