// Configuração do serviço de PDF (SCRUM-83), lida das variáveis de ambiente da Lambda. Nunca imprima os valores.

/** Origens do app que o serviço aceita abrir, como `https://app.exemplo.com` (sem caminho), separadas por vírgula. */
function lerOrigens(texto) {
  const origens = new Set();
  for (const parte of (texto ?? "").split(",")) {
    const bruto = parte.trim();
    if (!bruto) continue;
    try {
      const url = new URL(bruto);
      if (url.protocol === "https:" || url.protocol === "http:") origens.add(url.origin);
    } catch {
      // origem inválida é ignorada: sem nenhuma válida o serviço recusa tudo (falha fechada)
    }
  }
  return [...origens];
}

export function lerConfig(env = process.env) {
  return {
    /** Segredo compartilhado com o app (`PDF_SERVICE_TOKEN`), conferido no cabeçalho `Authorization: Bearer`. */
    token: (env.PDF_SERVICE_TOKEN ?? "").trim(),
    origensPermitidas: lerOrigens(env.ORIGENS_PERMITIDAS),
    /** Só para teste local: aceita `http://localhost` (na Lambda de verdade, só https). */
    permitirHttpLocal: env.PERMITIR_HTTP_LOCAL === "1",
  };
}

/** O serviço só funciona com o token e ao menos uma origem; sem isso a rota de saúde responde 503. */
export const configCompleta = (config) => config.token.length >= 16 && config.origensPermitidas.length > 0;
