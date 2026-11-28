// Entrada por senha (SCRUM-34): limite de tentativas, comparação com o hash de cada usuário ativo,
// `tentativa_acesso` e `registro_acao`. Chamada pelo `authorize` do Auth.js, então vale também para
// quem chamar /api/auth/callback/credentials direto, sem passar pela tela.
// Nunca grava, devolve nem loga a senha digitada.
import { verify } from "@node-rs/argon2";
import { eq } from "drizzle-orm";
import { registrarAcao, type Origem } from "../auditoria/registrar-acao";
import { usuario } from "../db/schema";
import type { Tx } from "./banco";
import { anotarTentativa, chaveDoEndereco, enderecoBloqueado } from "./limite";

export type Papel = "rh" | "admin";

/** Acima disto a tentativa é recusada sem comparar (ninguém digita isso no tablet). */
export const SENHA_MAXIMA = 256;

export type UsuarioAutenticado = {
  id: string;
  nome: string;
  papel: Papel;
  senhaVersao: number;
};

export type ResultadoLogin =
  | { ok: true; usuario: UsuarioAutenticado }
  | { ok: false; erro: "senha_incorreta" | "muitas_tentativas" };

/** Hash inválido no banco não derruba o login dos outros: só não casa. */
async function confere(hash: string, senha: string): Promise<boolean> {
  try {
    return await verify(hash, senha);
  } catch {
    return false;
  }
}

/**
 * O usuário ativo cuja senha casa, ou nulo. Sem nome de usuário na tela, a senha é comparada com o
 * hash de cada usuário ativo, um por um: o custo cresce com o número de usuários (cada argon2 leva
 * dezenas de ms). Aceitável porque são poucos (RH e Administração); o cadastro (SCRUM-43) recusa
 * senha que já casa com outro usuário ativo, então no máximo um casa.
 */
export async function usuarioDaSenha(
  tx: Pick<Tx, "select">,
  senha: string,
  excetoId?: string,
): Promise<UsuarioAutenticado | null> {
  if (!senha) return null;
  const ativos = await tx
    .select({
      id: usuario.id,
      nome: usuario.nome,
      papel: usuario.papel,
      senhaVersao: usuario.senhaVersao,
      senhaHash: usuario.senhaHash,
    })
    .from(usuario)
    .where(eq(usuario.ativo, true))
    .orderBy(usuario.criadoEm);
  for (const { senhaHash, ...dados } of ativos) {
    if (dados.id === excetoId) continue;
    if (await confere(senhaHash, senha)) return dados;
  }
  return null;
}

/** Roda dentro de uma transação; nunca lança por senha errada (a tentativa precisa ficar gravada). */
export async function autenticarPorSenha(
  tx: Tx,
  { senha, origem = {}, agora = new Date() }: { senha: string; origem?: Origem; agora?: Date },
): Promise<ResultadoLogin> {
  const chave = chaveDoEndereco(origem.ip);

  if (await enderecoBloqueado(tx, "login", chave, agora)) {
    await anotarTentativa(tx, "login", chave, false, agora);
    await registrarAcao(tx, {
      acao: "login.recusado",
      ator: { tipo: "sistema" },
      entidade: "usuario",
      depois: { motivo: "muitas_tentativas" },
      origem,
    });
    return { ok: false, erro: "muitas_tentativas" };
  }

  // Senha enorme custaria um argon2 longo por usuário ativo a cada tentativa: nem compara, conta
  // como errada. O cadastro recusa senha acima do mesmo teto (`senha_longa`), então ninguém fica de fora.
  const achado = [...senha].length > SENHA_MAXIMA ? null : await usuarioDaSenha(tx, senha);
  await anotarTentativa(tx, "login", chave, achado !== null, agora);

  if (!achado) {
    await registrarAcao(tx, {
      acao: "login.recusado",
      ator: { tipo: "sistema" },
      entidade: "usuario",
      depois: { motivo: "senha_incorreta" },
      origem,
    });
    return { ok: false, erro: "senha_incorreta" };
  }

  await tx.update(usuario).set({ ultimoAcessoEm: agora }).where(eq(usuario.id, achado.id));
  await registrarAcao(tx, {
    acao: "login.sucesso",
    ator: { tipo: "usuario", usuarioId: achado.id },
    entidade: "usuario",
    entidadeId: achado.id,
    origem,
  });
  return { ok: true, usuario: achado };
}
