// Endereço do próprio app, para o serviço de PDF abrir a página de impressão (SCRUM-83). O Chromium da Lambda vem de fora:
// precisa do endereço público. `APP_URL` manda; sem ela, o domínio de produção que a Vercel injeta. Puro.

export function origemDoApp(env: Record<string, string | undefined> = process.env): string | null {
  const manual = env.APP_URL?.trim();
  if (manual) {
    try {
      const url = new URL(manual);
      return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
    } catch {
      return null;
    }
  }
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return vercel && /^[a-z0-9.-]+$/i.test(vercel) ? `https://${vercel}` : null;
}

/** `https://app/relatorio/<tipo>?t=<token>` */
export const urlDeImpressao = (origem: string, tipo: string, token: string): string =>
  `${origem}/relatorio/${encodeURIComponent(tipo)}?t=${encodeURIComponent(token)}`;
