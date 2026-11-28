// Autorização das rotas de cron (SCRUM-44): a Vercel chama com `Authorization: Bearer <CRON_SECRET>`.
// Sem o segredo configurado, ninguém passa (falha fechada). Comparação em tempo constante.
import { createHash, timingSafeEqual } from "node:crypto";

import { tokenDoCabecalho } from "./aparelho";

const resumo = (texto: string) => createHash("sha256").update(texto).digest();

export function cronAutorizado(cabecalho: string | null | undefined, segredo: string | undefined): boolean {
  if (!segredo) return false;
  const enviado = tokenDoCabecalho(cabecalho);
  if (!enviado) return false;
  return timingSafeEqual(resumo(enviado), resumo(segredo));
}
