"use server";
// Admin › Usuários (SCRUM-43): toda ação confere `exigirAdmin()` no servidor e grava em transação
// com `registrarAcao`. As regras ficam em lib/auth/cadastro-usuarios.ts. A senha nunca volta na resposta.
import { origemDaRequisicao } from "@/lib/auditoria/origem";
import { exigirAdmin } from "@/lib/auth/acesso";
import {
  criarUsuarioNoBanco,
  desativarUsuarioNoBanco,
  redefinirSenhaNoBanco,
} from "@/lib/auth/cadastro-usuarios";
import { transacao } from "@/lib/db/cliente";

type Erro<E extends string> = { ok: false; erro: E };

async function autor() {
  const { usuarioId } = await exigirAdmin();
  return { usuarioId, origem: await origemDaRequisicao() };
}

export async function criarUsuario(dados: {
  nome: string;
  papel: "rh" | "admin";
  senha: string;
}): Promise<{ ok: true; usuarioId: string } | Erro<"nome_vazio" | "senha_curta" | "senha_longa" | "senha_repetida" | "papel_invalido">> {
  const quem = await autor();
  return transacao((tx) => criarUsuarioNoBanco(tx, dados, quem));
}

/** A pessoa cai no próximo acesso (sobe `senha_versao`). */
export async function redefinirSenha(dados: {
  usuarioId: string;
  senha: string;
}): Promise<{ ok: true } | Erro<"senha_curta" | "senha_longa" | "senha_repetida" | "nao_encontrado">> {
  const quem = await autor();
  return transacao((tx) => redefinirSenhaNoBanco(tx, dados, quem));
}

export async function desativarUsuario(
  usuarioId: string,
): Promise<{ ok: true } | Erro<"a_si_mesmo" | "ultimo_admin" | "nao_encontrado">> {
  const quem = await autor();
  return transacao((tx) => desativarUsuarioNoBanco(tx, usuarioId, quem));
}
