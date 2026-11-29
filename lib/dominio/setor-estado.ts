// `setor_estado`: a versão que as telas comparam no polling (SCRUM-39) e o último registro do setor.
// Toda escrita que muda o setor sobe a versão na mesma transação (SCRUM-38, SCRUM-44).
import { eq, sql } from "drizzle-orm";

import type { Tx } from "../auth/banco";
import { setorEstado } from "../db/schema";
import type { SetorId } from "./tablets";

/**
 * Trava a linha do setor até o fim da transação: dois tablets (ou o tablet e o cron) no mesmo setor
 * passam um de cada vez, e o saldo do "−1" e o lote aberto ficam certos.
 */
export async function travarSetor(tx: Tx, setorId: SetorId): Promise<void> {
  await tx.insert(setorEstado).values({ setorId }).onConflictDoNothing({ target: setorEstado.setorId });
  await tx.select({ v: setorEstado.versao }).from(setorEstado).where(eq(setorEstado.setorId, setorId)).for("update");
}

/** Sobe a versão do setor; com `registroEm`, também o último registro (o mais recente vence). */
export async function marcarMudanca(
  tx: Tx,
  setorId: SetorId,
  { agora, registroEm }: { agora: Date; registroEm?: Date },
): Promise<void> {
  await tx
    .update(setorEstado)
    .set({
      versao: sql`${setorEstado.versao} + 1`,
      ultimaAtividadeEm: agora,
      atualizadoEm: agora,
      ...(registroEm
        ? {
            ultimoRegistroEm: sql`greatest(coalesce(${setorEstado.ultimoRegistroEm}, ${registroEm.toISOString()}::timestamptz), ${registroEm.toISOString()}::timestamptz)`,
          }
        : {}),
    })
    .where(eq(setorEstado.setorId, setorId));
}

/** Versão que o tablet manda em `?v=`: `AAAA-MM-DD:versao` (o dia entra para a virada da meia-noite). */
export const versaoDoSetor = (dia: string, versao: number) => `${dia}:${versao}`;

/**
 * Versão com prazo (`<base>:<ms>`): a situação de um setor muda sozinha num instante conhecido (o setor
 * rodando vira `parado_sem_motivo` quando passa o limite do aviso), sem escrita nova que suba a versão.
 * Sem prazo, só a base. O prazo vem depois de um `:` a mais: quem separa a versão por `:` continua lendo
 * `[dia, versao]` nas duas primeiras partes.
 */
export const versaoComPrazo = (base: string, prazo: Date | null) => (prazo ? `${base}:${prazo.getTime()}` : base);

/**
 * O `?v=` do aparelho ainda vale: mesma base e, se tiver prazo, o prazo ainda não chegou. Passado o
 * prazo, a leitura monta tudo de novo (e a parada aparece no polling seguinte, sem escrita).
 */
export function versaoAindaVale(v: string | null | undefined, base: string, agora: Date): boolean {
  if (!v) return false;
  if (v === base) return true;
  if (!v.startsWith(`${base}:`)) return false;
  const prazo = v.slice(base.length + 1);
  return /^\d+$/.test(prazo) && agora.getTime() < Number(prazo);
}

/** A versão atual (0 sem linha). */
export async function versaoAtual(tx: Pick<Tx, "select">, setorId: SetorId): Promise<number> {
  const [linha] = await tx.select({ v: setorEstado.versao }).from(setorEstado).where(eq(setorEstado.setorId, setorId));
  return Number(linha?.v ?? 0);
}

/**
 * Só a versão do setor (SCRUM-17): escrita de fora do setor (o RH mexendo no estoque e nas OP que o tablet do Teste
 * mostra) que o polling do tablet precisa ver. Não mexe na última atividade nem no último registro (`marcarMudanca`
 * mexe na última atividade): uma ação do RH não é atividade da Embalagem. O aviso de parada não depende disso (ele lê
 * os registros, o fim da última pausa e a dispensa, não `setor_estado.ultima_atividade_em`).
 */
export async function subirVersaoDoSetor(tx: Tx, setorId: SetorId, agora: Date): Promise<void> {
  await tx.insert(setorEstado).values({ setorId }).onConflictDoNothing({ target: setorEstado.setorId });
  await tx
    .update(setorEstado)
    .set({ versao: sql`${setorEstado.versao} + 1`, atualizadoEm: agora })
    .where(eq(setorEstado.setorId, setorId));
}
