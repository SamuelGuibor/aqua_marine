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

/** A versão atual (0 sem linha). */
export async function versaoAtual(tx: Pick<Tx, "select">, setorId: SetorId): Promise<number> {
  const [linha] = await tx.select({ v: setorEstado.versao }).from(setorEstado).where(eq(setorEstado.setorId, setorId));
  return Number(linha?.v ?? 0);
}
