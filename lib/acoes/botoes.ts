"use server";
// Admin › Botões ESP32 (SCRUM-89): toda ação confere `exigirAdmin()` no servidor e grava em transação com
// `registrarAcao`. As regras ficam em lib/auth/cadastro-botoes.ts. O token só volta na resposta de quem o
// criou ou regenerou: não é gravado nem vai para log.
import { updateTag } from "next/cache";

import { origemDaRequisicao } from "@/lib/auditoria/origem";
import { exigirAdmin } from "@/lib/auth/acesso";
import { ehViolacaoUnica, type Tx } from "@/lib/auth/banco";
import {
  criarBotaoNoBanco,
  type DadosDoBotao,
  editarBotaoNoBanco,
  type ErroDosDados,
  gerarNovoTokenNoBanco,
  INDICE_MESA_DO_BOTAO,
  mudarAtivoDoBotaoNoBanco,
} from "@/lib/auth/cadastro-botoes";
import { segredoDosPulsos } from "@/lib/auth/token-botao";
import { TAG_CONFIG_MESAS } from "@/lib/cache/tags";
import { transacao } from "@/lib/db/cliente";

type Erro<E extends string> = { ok: false; erro: E };

async function comoAdmin<T extends { ok: boolean }>(
  fn: (tx: Tx, autor: { usuarioId: string; origem: Awaited<ReturnType<typeof origemDaRequisicao>> }) => Promise<T>,
): Promise<T> {
  const { usuarioId } = await exigirAdmin();
  const origem = await origemDaRequisicao();
  const resultado = await transacao((tx) => fn(tx, { usuarioId, origem }));
  // Mesas e Montagem mostram o botão da mesa.
  if (resultado.ok) updateTag(TAG_CONFIG_MESAS);
  return resultado;
}

/** Dois cadastros na mesma mesa ao mesmo tempo: o índice único recusa o segundo. */
async function mesaOcupadaSeColidir<T>(fn: () => Promise<T>): Promise<T | Erro<"mesa_ocupada">> {
  try {
    return await fn();
  } catch (erro) {
    if (ehViolacaoUnica(erro, INDICE_MESA_DO_BOTAO)) return { ok: false, erro: "mesa_ocupada" };
    throw erro;
  }
}

export async function criarBotao(
  dados: DadosDoBotao,
): Promise<{ ok: true; botaoId: string; token: string } | Erro<ErroDosDados | "sem_segredo">> {
  return mesaOcupadaSeColidir(() => comoAdmin((tx, autor) => criarBotaoNoBanco(tx, dados, autor, segredoDosPulsos())));
}

export async function editarBotao(
  dados: DadosDoBotao & { botaoId: string },
): Promise<{ ok: true } | Erro<ErroDosDados | "nao_encontrado">> {
  return mesaOcupadaSeColidir(() => comoAdmin((tx, autor) => editarBotaoNoBanco(tx, dados, autor)));
}

/** Sobe a versão do token: o atual para de funcionar na hora. */
export async function gerarNovoToken(
  botaoId: string,
): Promise<{ ok: true; token: string } | Erro<"nao_encontrado" | "sem_segredo">> {
  return comoAdmin((tx, autor) => gerarNovoTokenNoBanco(tx, botaoId, autor, segredoDosPulsos()));
}

export async function desativarBotao(botaoId: string): Promise<{ ok: true } | Erro<"nao_encontrado">> {
  return comoAdmin((tx, autor) => mudarAtivoDoBotaoNoBanco(tx, botaoId, false, autor));
}

export async function reativarBotao(botaoId: string): Promise<{ ok: true } | Erro<"nao_encontrado">> {
  return comoAdmin((tx, autor) => mudarAtivoDoBotaoNoBanco(tx, botaoId, true, autor));
}
