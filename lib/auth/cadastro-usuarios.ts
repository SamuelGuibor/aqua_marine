// Regras do cadastro de usuários (SCRUM-43): criar, redefinir senha e desativar.
// Recebem o `tx` e o autor já conferido (`exigirAdmin` fica na action). A senha só existe aqui
// em memória: vai para o banco como hash argon2id e nunca para o registro de ações.
import { and, eq, sql } from "drizzle-orm";
import { registrarAcao, type Origem } from "../auditoria/registrar-acao";
import { usuario } from "../db/schema";
import type { Tx } from "./banco";
import { type Papel, SENHA_MAXIMA, usuarioDaSenha } from "./login";
import { gerarHashDeSenha } from "./senha";

type Erro<E extends string> = { ok: false; erro: E };
type Autor = { usuarioId: string; origem?: Origem };

export const SENHA_MINIMA = 8;

export function ehPapel(valor: unknown): valor is Papel {
  return valor === "rh" || valor === "admin";
}

function senhaCurta(senha: unknown): boolean {
  // Conta caracteres, não bytes; a senha não é aparada (espaço vale como caractere).
  return typeof senha !== "string" || [...senha].length < SENHA_MINIMA;
}

/** Acima do teto do login a pessoa nunca conseguiria entrar: o cadastro recusa antes. */
function senhaLonga(senha: string): boolean {
  return [...senha].length > SENHA_MAXIMA;
}

function ehUuid(valor: string): boolean {
  return /^[0-9a-f-]{36}$/i.test(valor);
}

/** O login acha o usuário pela senha: duas pessoas ativas com a mesma senha não podem existir. */
async function senhaDeOutroAtivo(tx: Tx, senha: string, excetoId?: string): Promise<boolean> {
  return (await usuarioDaSenha(tx, senha, excetoId)) !== null;
}

/** Serializa as trocas que dependem de "quem está ativo" (senha repetida, último admin). */
async function travarUsuarios(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('usuario.ativos'))`);
}

export async function criarUsuarioNoBanco(
  tx: Tx,
  dados: { nome: string; papel: string; senha: string },
  { usuarioId, origem }: Autor,
): Promise<{ ok: true; usuarioId: string } | Erro<"nome_vazio" | "senha_curta" | "senha_longa" | "senha_repetida" | "papel_invalido">> {
  const nome = typeof dados.nome === "string" ? dados.nome.trim() : "";
  if (!nome) return { ok: false, erro: "nome_vazio" };
  if (!ehPapel(dados.papel)) return { ok: false, erro: "papel_invalido" };
  if (senhaCurta(dados.senha)) return { ok: false, erro: "senha_curta" };
  if (senhaLonga(dados.senha)) return { ok: false, erro: "senha_longa" };

  await travarUsuarios(tx);
  if (await senhaDeOutroAtivo(tx, dados.senha)) return { ok: false, erro: "senha_repetida" };

  const [novo] = await tx
    .insert(usuario)
    .values({ nome, papel: dados.papel, senhaHash: await gerarHashDeSenha(dados.senha), criadoPor: usuarioId })
    .returning({ id: usuario.id });

  await registrarAcao(tx, {
    acao: "usuario.criado",
    ator: { tipo: "usuario", usuarioId },
    entidade: "usuario",
    entidadeId: novo.id,
    depois: { nome, papel: dados.papel },
    origem,
  });
  return { ok: true, usuarioId: novo.id };
}

/** Sobe `senha_versao`: as sessões abertas da pessoa caem no próximo acesso. */
export async function redefinirSenhaNoBanco(
  tx: Tx,
  dados: { usuarioId: string; senha: string },
  { usuarioId: autorId, origem }: Autor,
): Promise<{ ok: true } | Erro<"senha_curta" | "senha_longa" | "senha_repetida" | "nao_encontrado">> {
  if (senhaCurta(dados.senha)) return { ok: false, erro: "senha_curta" };
  if (senhaLonga(dados.senha)) return { ok: false, erro: "senha_longa" };
  if (typeof dados.usuarioId !== "string" || !ehUuid(dados.usuarioId)) return { ok: false, erro: "nao_encontrado" };

  await travarUsuarios(tx);
  const [alvo] = await tx
    .select({ id: usuario.id, versao: usuario.senhaVersao })
    .from(usuario)
    .where(eq(usuario.id, dados.usuarioId))
    .limit(1);
  if (!alvo) return { ok: false, erro: "nao_encontrado" };
  if (await senhaDeOutroAtivo(tx, dados.senha, alvo.id)) return { ok: false, erro: "senha_repetida" };

  await tx
    .update(usuario)
    .set({ senhaHash: await gerarHashDeSenha(dados.senha), senhaVersao: alvo.versao + 1 })
    .where(eq(usuario.id, alvo.id));

  // A chave não pode conter "senha": `registrarAcao` tiraria o campo.
  await registrarAcao(tx, {
    acao: "usuario.senha_trocada",
    ator: { tipo: "usuario", usuarioId: autorId },
    entidade: "usuario",
    entidadeId: alvo.id,
    antes: { versao: alvo.versao },
    depois: { versao: alvo.versao + 1 },
    origem,
  });
  return { ok: true };
}

/** Não existe excluir. Ninguém desativa a si mesmo, e o sistema nunca fica sem administrador ativo. */
export async function desativarUsuarioNoBanco(
  tx: Tx,
  alvoId: string,
  { usuarioId: autorId, origem }: Autor,
): Promise<{ ok: true } | Erro<"a_si_mesmo" | "ultimo_admin" | "nao_encontrado">> {
  if (alvoId === autorId) return { ok: false, erro: "a_si_mesmo" };
  if (typeof alvoId !== "string" || !ehUuid(alvoId)) return { ok: false, erro: "nao_encontrado" };

  await travarUsuarios(tx);
  const [alvo] = await tx
    .select({ id: usuario.id, papel: usuario.papel, ativo: usuario.ativo })
    .from(usuario)
    .where(eq(usuario.id, alvoId))
    .limit(1);
  if (!alvo) return { ok: false, erro: "nao_encontrado" };
  if (!alvo.ativo) return { ok: true };

  if (alvo.papel === "admin") {
    const admins = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(usuario)
      .where(and(eq(usuario.papel, "admin"), eq(usuario.ativo, true)));
    if (Number(admins[0].n) <= 1) return { ok: false, erro: "ultimo_admin" };
  }

  await tx.update(usuario).set({ ativo: false }).where(eq(usuario.id, alvo.id));
  await registrarAcao(tx, {
    acao: "usuario.desativado",
    ator: { tipo: "usuario", usuarioId: autorId },
    entidade: "usuario",
    entidadeId: alvo.id,
    antes: { ativo: true },
    depois: { ativo: false },
    origem,
  });
  return { ok: true };
}
