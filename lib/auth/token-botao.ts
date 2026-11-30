// Token do botão ESP32 (SCRUM-88, SCRUM-89): `<id>.<versao>.<HMAC-SHA256>` assinado com ESP32_PULSO_SEGREDO.
// Nada é guardado: o token é derivado do cadastro, e subir `botao_esp32.token_versao` invalida o anterior.
// Puro (sem banco e sem Next). Nunca imprima o token nem o segredo.
import { createHmac, timingSafeEqual } from "node:crypto";

/** Menor segredo aceito: curto demais, o token poderia ser forjado por tentativa. */
export const TAMANHO_MINIMO_DO_SEGREDO = 32;

/** O segredo do ambiente, ou `null` se falta ou é curto (a rota responde 503 e o Admin não gera token). */
export function segredoDosPulsos(env: Record<string, string | undefined> = process.env): string | null {
  const segredo = env.ESP32_PULSO_SEGREDO?.trim();
  return segredo && segredo.length >= TAMANHO_MINIMO_DO_SEGREDO ? segredo : null;
}

const assinar = (corpo: string, segredo: string) => createHmac("sha256", segredo).update(corpo).digest("base64url");

export function gerarTokenDoBotao(botaoId: string, versao: number, segredo: string): string {
  const corpo = `${botaoId}.${versao}`;
  return `${corpo}.${assinar(corpo, segredo)}`;
}

const FORMATO = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([1-9]\d{0,8})\.([A-Za-z0-9_-]{43})$/;

export type TokenDoBotao = { botaoId: string; versao: number };

/** O botão e a versão de um token com assinatura válida; `null` para qualquer outra coisa. */
export function conferirTokenDoBotao(token: string | null | undefined, segredo: string): TokenDoBotao | null {
  const partes = token ? FORMATO.exec(token) : null;
  if (!partes) return null;
  const [, botaoId, versao, assinatura] = partes;
  // Comparação em tempo constante; os dois lados têm 43 caracteres.
  const esperada = assinar(`${botaoId}.${versao}`, segredo);
  if (!timingSafeEqual(Buffer.from(assinatura), Buffer.from(esperada))) return null;
  return { botaoId, versao: Number(versao) };
}
