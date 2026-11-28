"use server";
// Admin › Tablets (SCRUM-36): toda ação confere `exigirAdmin()` no servidor, grava em transação
// com `registrarAcao` e atualiza a lista (`updateTag`). As regras ficam em lib/auth/cadastro-tablets.ts.
import { updateTag } from "next/cache";
import { origemDaRequisicao } from "@/lib/auditoria/origem";
import { exigirAdmin } from "@/lib/auth/acesso";
import { ehViolacaoUnica, type Tx } from "@/lib/auth/banco";
import {
  arquivarTabletNoBanco,
  criarTabletNoBanco,
  desvincularTabletNoBanco,
  editarTabletNoBanco,
  gerarNovoCodigoNoBanco,
  INDICE_NOME_TABLET,
} from "@/lib/auth/cadastro-tablets";
import { transacao } from "@/lib/db/cliente";
import type { SetorId } from "@/lib/dominio/tablets";

type Erro<E extends string> = { ok: false; erro: E };

const TAG = "config:tablets";

async function comoAdmin<T extends { ok: boolean }>(
  fn: (tx: Tx, autor: { usuarioId: string; origem: Awaited<ReturnType<typeof origemDaRequisicao>> }) => Promise<T>,
): Promise<T> {
  const { usuarioId } = await exigirAdmin();
  const origem = await origemDaRequisicao();
  const resultado = await transacao((tx) => fn(tx, { usuarioId, origem }));
  if (resultado.ok) updateTag(TAG);
  return resultado;
}

/** Dois cadastros com o mesmo nome ao mesmo tempo: o índice único recusa o segundo. */
async function nomeRepetidoSeColidir<T>(fn: () => Promise<T>): Promise<T | Erro<"nome_repetido">> {
  try {
    return await fn();
  } catch (erro) {
    if (ehViolacaoUnica(erro, INDICE_NOME_TABLET)) return { ok: false, erro: "nome_repetido" };
    throw erro;
  }
}

export async function criarTablet(dados: {
  nome: string;
  setorId: SetorId;
}): Promise<{ ok: true; tabletId: string; codigo: string } | Erro<"nome_vazio" | "nome_repetido" | "setor_invalido">> {
  return nomeRepetidoSeColidir(() => comoAdmin((tx, autor) => criarTabletNoBanco(tx, dados, autor)));
}

export async function editarTablet(dados: {
  tabletId: string;
  nome: string;
  setorId: SetorId;
}): Promise<{ ok: true } | Erro<"nome_vazio" | "nome_repetido" | "setor_invalido" | "nao_encontrado">> {
  return nomeRepetidoSeColidir(() => comoAdmin((tx, autor) => editarTabletNoBanco(tx, dados, autor)));
}

/** Troca o código e derruba o aparelho vinculado na hora. */
export async function gerarNovoCodigo(tabletId: string): Promise<{ ok: true; codigo: string } | Erro<"nao_encontrado">> {
  return comoAdmin((tx, autor) => gerarNovoCodigoNoBanco(tx, tabletId, autor));
}

export async function desvincularTablet(tabletId: string): Promise<{ ok: true } | Erro<"nao_encontrado" | "sem_vinculo">> {
  return comoAdmin((tx, autor) => desvincularTabletNoBanco(tx, tabletId, autor));
}

export async function arquivarTablet(tabletId: string): Promise<{ ok: true } | Erro<"nao_encontrado">> {
  return comoAdmin((tx, autor) => arquivarTabletNoBanco(tx, tabletId, autor));
}
