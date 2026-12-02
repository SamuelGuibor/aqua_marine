// Token da página de impressão do relatório (SCRUM-83): `<carga em base64url>.<HMAC-SHA256>`, válido por 5 minutos.
// A carga leva os filtros já com o período resolvido e o instante em que o pedido foi feito; nada é guardado no banco.
// A página `/relatorio/<tipo>?t=<token>` só mostra dado com um token válido (o Chromium da Lambda não tem sessão).
// Puro (sem banco e sem Next). Nunca imprima o token nem o segredo.
import { createHmac, timingSafeEqual } from "node:crypto";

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
  /** Filtros do pedido, com o período já resolvido em `datas`. */
  filtros: FiltrosExportar;
  /** Instante do pedido (vai no rodapé "Gerado em"). */
  geradoEm: Date;
};

const assinar = (corpo: string, segredo: string) => createHmac("sha256", segredo).update(corpo).digest("base64url");

export function gerarTokenDeImpressao(carga: CargaDeImpressao, segredo: string, agora: Date = new Date()): string {
  const corpo = Buffer.from(
    JSON.stringify({ f: carga.filtros, g: carga.geradoEm.toISOString(), e: agora.getTime() + VALIDADE_DO_TOKEN_MS }),
  ).toString("base64url");
  return `${corpo}.${assinar(corpo, segredo)}`;
}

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
  const { f, g, e } = bruto as { f?: unknown; g?: unknown; e?: unknown };
  if (typeof e !== "number" || !Number.isFinite(e) || agora.getTime() > e) return null;
  if (typeof g !== "string") return null;
  const geradoEm = new Date(g);
  if (Number.isNaN(geradoEm.getTime())) return null;
  // O período tem de vir resolvido: a página nunca recalcula "mês" ou "7 dias" com a hora dela.
  const filtros = entradaExportar.safeParse(f);
  if (!filtros.success || filtros.data.periodo.tipo !== "datas") return null;
  return { filtros: filtros.data, geradoEm };
}
