// Token da página de impressão do relatório (SCRUM-83): `<carga em base64url>.<HMAC-SHA256>`, válido por 5 minutos.
// A carga leva os filtros (com a escolha de período original, para o título sair como o da prévia), o trecho já resolvido
// (`de`..`ate`, calculado no pedido: a página nunca refaz a conta com a hora dela) e o instante do pedido; nada é guardado no banco.
// A página `/relatorio/<tipo>?t=<token>` só mostra dado com um token válido (o Chromium da Lambda não tem sessão).
// Puro (sem banco e sem Next). Nunca imprima o token nem o segredo.
import { createHmac, timingSafeEqual } from "node:crypto";

import { z } from "zod";

import type { FiltrosExportar } from "../dominio/exportar";
import { entradaExportar } from "../validacao/exportar";

/** Quanto tempo o token vale: o suficiente para o serviço de PDF abrir a página, e só isso. */
export const VALIDADE_DO_TOKEN_MS = 5 * 60_000;
/** Menor segredo aceito (o `AUTH_SECRET` gerado por `npx auth secret` tem 44 caracteres). */
export const TAMANHO_MINIMO_DO_SEGREDO = 32;

const ROTULO = "aquapulse:impressao-relatorio:v1";

/**
 * O segredo de assinatura, derivado do `AUTH_SECRET` com um rótulo próprio (o token de impressão não vale como nenhum
 * outro token do app). `null` se falta ou é curto: a página responde 401 e o PDF não é gerado.
 */
export function segredoDeImpressao(env: Record<string, string | undefined> = process.env): string | null {
  const base = env.AUTH_SECRET?.trim();
  if (!base || base.length < TAMANHO_MINIMO_DO_SEGREDO) return null;
  return createHmac("sha256", base).update(ROTULO).digest("base64url");
}

export type CargaDeImpressao = {
  /** Filtros do pedido, como o painel os mandou. */
  filtros: FiltrosExportar;
  /** O período resolvido no pedido (ambos os dias incluídos). */
  trecho: { de: string; ate: string };
  /** Instante do pedido (vai no rodapé "Gerado em"). */
  geradoEm: Date;
};

const assinar = (corpo: string, segredo: string) => createHmac("sha256", segredo).update(corpo).digest("base64url");

export function gerarTokenDeImpressao(carga: CargaDeImpressao, segredo: string, agora: Date = new Date()): string {
  const corpo = Buffer.from(
    JSON.stringify({ f: carga.filtros, t: carga.trecho, g: carga.geradoEm.toISOString(), e: agora.getTime() + VALIDADE_DO_TOKEN_MS }),
  ).toString("base64url");
  return `${corpo}.${assinar(corpo, segredo)}`;
}

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const trechoDoToken = z.object({ de: dia, ate: dia });

const FORMATO = /^([A-Za-z0-9_-]{1,4096})\.([A-Za-z0-9_-]{43})$/;

/** A carga de um token com assinatura válida e dentro do prazo; `null` para qualquer outra coisa. */
export function conferirTokenDeImpressao(
  token: string | null | undefined,
  segredo: string,
  agora: Date = new Date(),
): CargaDeImpressao | null {
  const partes = token ? FORMATO.exec(token) : null;
  if (!partes) return null;
  const [, corpo, assinatura] = partes;
  // Comparação em tempo constante; os dois lados têm 43 caracteres.
  if (!timingSafeEqual(Buffer.from(assinatura), Buffer.from(assinar(corpo, segredo)))) return null;

  let bruto: unknown;
  try {
    bruto = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof bruto !== "object" || bruto === null) return null;
  const { f, t, g, e } = bruto as { f?: unknown; t?: unknown; g?: unknown; e?: unknown };
  if (typeof e !== "number" || !Number.isFinite(e) || agora.getTime() > e) return null;
  if (typeof g !== "string") return null;
  const geradoEm = new Date(g);
  if (Number.isNaN(geradoEm.getTime())) return null;
  const filtros = entradaExportar.safeParse(f);
  const trecho = trechoDoToken.safeParse(t);
  if (!filtros.success || !trecho.success || trecho.data.de > trecho.data.ate) return null;
  return { filtros: filtros.data, trecho: trecho.data, geradoEm };
}

/**
 * Quem pode abrir uma página de impressão: só `/relatorio/<tipo>` com um token válido DAQUELE tipo. É o que o proxy.ts
 * confere (responde 401 no resto); a página confere de novo.
 */
export function podeAbrirImpressao(
  caminho: string,
  token: string | null | undefined,
  segredo: string | null,
  agora: Date = new Date(),
): boolean {
  const partes = /^\/relatorio\/([a-z_]+)\/?$/.exec(caminho);
  if (!partes || !segredo) return false;
  return conferirTokenDeImpressao(token, segredo, agora)?.filtros.tipo === partes[1];
}
