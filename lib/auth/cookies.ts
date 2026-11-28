// Nomes dos cookies de acesso, num módulo sem dependência para o proxy.ts poder importar.

/** Token do aparelho vinculado (httpOnly, 1 ano). O de sessão é o padrão do Auth.js (`authjs.session-token`). */
export const COOKIE_TABLET = "aquapulse_tablet";
export const VALIDADE_COOKIE_TABLET_S = 365 * 24 * 60 * 60;

/** Cookie de sessão do Auth.js, com ou sem `__Secure-` e em pedaços (`.0`, `.1`) se for grande. */
export const COOKIE_SESSAO = /^(__Secure-)?authjs\.session-token(\.\d+)?$/;
