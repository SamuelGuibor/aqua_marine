// Que endereços o serviço aceita abrir (SCRUM-83). Só a página de impressão do próprio app: `<origem>/relatorio/<tipo>`.
// Qualquer outra coisa (outro domínio, outro caminho, http fora do teste local, usuário/senha na URL) é recusada, para o
// serviço nunca virar um "abridor de páginas" para quem tiver o token.

const CAMINHO = /^\/relatorio\/[a-z_]+\/?$/;
// `host.docker.internal`: o container de teste (docker run) falando com o app que roda na máquina de quem desenvolve.
const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]", "host.docker.internal"]);
export const TAMANHO_MAXIMO_DA_URL = 4096;

/** A URL normalizada, ou `null` se não for um endereço permitido. */
export function enderecoPermitido(bruto, { origensPermitidas, permitirHttpLocal }) {
  if (typeof bruto !== "string" || bruto.length === 0 || bruto.length > TAMANHO_MAXIMO_DA_URL) return null;
  let url;
  try {
    url = new URL(bruto);
  } catch {
    return null;
  }
  if (url.username || url.password || url.hash) return null;
  const https = url.protocol === "https:";
  const httpLocal = permitirHttpLocal && url.protocol === "http:" && LOCAL.has(url.hostname);
  if (!https && !httpLocal) return null;
  if (!origensPermitidas.includes(url.origin)) return null;
  if (!CAMINHO.test(url.pathname)) return null;
  return url.href;
}

/** Origem (esquema + domínio + porta) de uma URL, ou `null`. Usado para barrar pedidos de outros domínios dentro da página. */
export function origemDe(texto) {
  try {
    return new URL(texto).origin;
  } catch {
    return null;
  }
}
