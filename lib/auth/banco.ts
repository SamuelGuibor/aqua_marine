// O que as regras de acesso usam do banco: o `tx` de `transacao` (Neon) ou o PGlite dos testes.
// As regras recebem o `tx` em vez de abrir conexão, para o teste rodar sem o Neon.
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "../db/schema";

export type Tx = Pick<
  PgDatabase<PgQueryResultHKT, typeof schema>,
  "select" | "insert" | "update" | "execute"
>;

/** Violação de `unique` (23505) num índice específico; o Drizzle embrulha o erro do Postgres em `cause`. */
export function ehViolacaoUnica(erro: unknown, indice: string): boolean {
  for (let e = erro as { code?: unknown; constraint?: unknown; cause?: unknown } | undefined, i = 0; e && i < 4; i++) {
    if (e.code === "23505" && (e.constraint === indice || String((e as Error).message ?? "").includes(indice))) {
      return true;
    }
    e = e.cause as typeof e;
  }
  return false;
}
