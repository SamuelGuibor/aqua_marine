// `exigirBotao` (SCRUM-88): a autenticação das rotas do botão. Confere a assinatura do token e, numa consulta só,
// o cadastro (ativo e versão) e a mesa para onde o aperto vai. Recebe o `tx` (Neon ou PGlite) e não importa o Next.
import { eq } from "drizzle-orm";

import { botaoEsp32, mesa } from "../db/schema";
import type { Tx } from "./banco";
import { conferirTokenDoBotao } from "./token-botao";

export type MesaDoBotao = {
  id: string;
  numero: number;
  ativa: boolean;
  operadoraId: string | null;
  medidaId: number | null;
};

export type BotaoAutenticado = { id: string; nome: string; mesa: MesaDoBotao | null };

export type MotivoBotaoRecusado = "token_invalido" | "token_antigo" | "botao_desativado";

export type AcessoDoBotao =
  | { ok: true; botao: BotaoAutenticado }
  /** `botao` só vem em `botao_desativado` (token certo): os pulsos ficam guardados como `botao_inativo`. */
  | { ok: false; erro: MotivoBotaoRecusado; botao?: BotaoAutenticado };

/** A mesa recebe contagem: ativa, com operadora e medida. */
export function mesaPronta(
  m: MesaDoBotao | null,
): m is MesaDoBotao & { operadoraId: string; medidaId: number } {
  return Boolean(m && m.ativa && m.operadoraId && m.medidaId !== null);
}

export async function exigirBotao(
  tx: Pick<Tx, "select">,
  token: string | null,
  segredo: string,
): Promise<AcessoDoBotao> {
  const lido = conferirTokenDoBotao(token, segredo);
  if (!lido) return { ok: false, erro: "token_invalido" };
  const [linha] = await tx
    .select({
      id: botaoEsp32.id,
      nome: botaoEsp32.nome,
      ativo: botaoEsp32.ativo,
      versao: botaoEsp32.tokenVersao,
      mesaId: mesa.id,
      numero: mesa.numero,
      ativa: mesa.ativa,
      operadoraId: mesa.operadoraId,
      medidaId: mesa.medidaId,
    })
    .from(botaoEsp32)
    .leftJoin(mesa, eq(mesa.id, botaoEsp32.mesaId))
    .where(eq(botaoEsp32.id, lido.botaoId));
  if (!linha) return { ok: false, erro: "token_invalido" };
  if (linha.versao !== lido.versao) return { ok: false, erro: "token_antigo" };
  const botao: BotaoAutenticado = {
    id: linha.id,
    nome: linha.nome,
    mesa:
      linha.mesaId === null
        ? null
        : {
            id: linha.mesaId,
            numero: linha.numero!,
            ativa: linha.ativa!,
            operadoraId: linha.operadoraId,
            medidaId: linha.medidaId,
          },
  };
  if (!linha.ativo) return { ok: false, erro: "botao_desativado", botao };
  return { ok: true, botao };
}
