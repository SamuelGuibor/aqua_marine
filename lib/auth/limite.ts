// Limite de tentativas por endereço: login (SCRUM-34) e vínculo de tablet (SCRUM-36).
// Uma linha em `tentativa_acesso` por tentativa. A conta da janela é pura (`bloqueadoAte`);
// a leitura e a escrita recebem o `tx`, para o teste rodar no PGlite.
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { tentativaAcesso } from "../db/schema";
import type { Tx } from "./banco";

export type Alvo = "login" | "vinculo";

export type Limite = {
  /** Erros seguidos (sem acerto no meio) que disparam o bloqueio. */
  erros: number;
  /** Os erros precisam caber nesta janela. */
  janelaMs: number;
  /** Quanto tempo fica bloqueado depois do último erro que fechou a conta. */
  bloqueioMs: number;
};

const QUINZE_MIN = 15 * 60_000;

export const LIMITES: Record<Alvo, Limite> = {
  login: { erros: 5, janelaMs: QUINZE_MIN, bloqueioMs: QUINZE_MIN },
  vinculo: { erros: 10, janelaMs: QUINZE_MIN, bloqueioMs: QUINZE_MIN },
};

export type Tentativa = { sucesso: boolean; ocorridoEm: Date };

/**
 * Até quando o endereço fica bloqueado, ou nulo. Conta só os erros depois do último acerto.
 * Bloqueia quando `erros` erros cabem na janela; o bloqueio vale `bloqueioMs` a partir do erro
 * que fechou a conta. A tentativa feita durante o bloqueio também é gravada como erro (uma linha
 * por tentativa), então insistir estende o bloqueio.
 */
export function bloqueadoAte(tentativas: readonly Tentativa[], limite: Limite): Date | null {
  const ordem = [...tentativas].sort((a, b) => a.ocorridoEm.getTime() - b.ocorridoEm.getTime());
  const ultimoAcerto = ordem.findLastIndex((t) => t.sucesso);
  const erros = ordem.slice(ultimoAcerto + 1).map((t) => t.ocorridoEm.getTime());
  let ate: number | null = null;
  for (let i = limite.erros - 1; i < erros.length; i++) {
    if (erros[i] - erros[i - limite.erros + 1] <= limite.janelaMs) {
      ate = erros[i] + limite.bloqueioMs;
    }
  }
  return ate === null ? null : new Date(ate);
}

export function estaBloqueado(tentativas: readonly Tentativa[], limite: Limite, agora: Date): boolean {
  const ate = bloqueadoAte(tentativas, limite);
  return ate !== null && ate.getTime() > agora.getTime();
}

/** A chave da tentativa é o IP; sem IP (rede local sem proxy) todos caem na mesma chave. */
export function chaveDoEndereco(ip: string | null | undefined): string {
  return ip?.trim() || "sem-ip";
}

/** Tentativas que ainda pesam: as da janela mais as do bloqueio. */
async function tentativasRecentes(tx: Tx, alvo: Alvo, chave: string, agora: Date): Promise<Tentativa[]> {
  const { janelaMs, bloqueioMs, erros } = LIMITES[alvo];
  const desde = new Date(agora.getTime() - janelaMs - bloqueioMs);
  return tx
    .select({ sucesso: tentativaAcesso.sucesso, ocorridoEm: tentativaAcesso.ocorridoEm })
    .from(tentativaAcesso)
    .where(
      and(
        eq(tentativaAcesso.alvo, alvo),
        eq(tentativaAcesso.chave, chave),
        gte(tentativaAcesso.ocorridoEm, desde),
      ),
    )
    .orderBy(desc(tentativaAcesso.ocorridoEm))
    // Quem martela o botão gera muitas linhas; as mais novas bastam para a conta.
    .limit(erros * 20);
}

/**
 * Confere o bloqueio e trava o endereço até o fim da transação. Sem a trava, pedidos em paralelo
 * do mesmo endereço liam a mesma contagem antes de qualquer um gravar o erro e furavam o limite.
 * Chame no começo da transação que depois grava a tentativa (`anotarTentativa`).
 */
export async function enderecoBloqueado(tx: Tx, alvo: Alvo, chave: string, agora = new Date()): Promise<boolean> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`tentativa:${alvo}:${chave}`}))`);
  return estaBloqueado(await tentativasRecentes(tx, alvo, chave, agora), LIMITES[alvo], agora);
}

export async function anotarTentativa(
  tx: Tx,
  alvo: Alvo,
  chave: string,
  sucesso: boolean,
  agora = new Date(),
): Promise<void> {
  await tx.insert(tentativaAcesso).values({ alvo, chave, sucesso, ocorridoEm: agora });
}
