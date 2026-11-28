"use server";
// Entrar e Sair (SCRUM-34). A conferência da senha, o limite de tentativas e o registro de
// `login.sucesso`/`login.recusado` (com IP) ficam no `authorize` (lib/auth/login.ts), para valerem
// também na rota do Auth.js. A senha nunca volta na resposta nem vai para log.
import { CredentialsSignin } from "next-auth";
import { redirect } from "next/navigation";
import { origemDaRequisicao } from "@/lib/auditoria/origem";
import { registrarAcao } from "@/lib/auditoria/registrar-acao";
import { lerSessao } from "@/lib/auth/acesso";
import { signIn, signOut } from "@/lib/auth/auth";
import { transacao } from "@/lib/db/cliente";

export type ResultadoEntrar = { erro: "senha_incorreta" | "muitas_tentativas" } | undefined;

/** Campo "senha" do formulário. Certo → redirect("/area"). */
export async function entrar(_anterior: ResultadoEntrar, dados: FormData): Promise<ResultadoEntrar> {
  const senha = dados.get("senha");
  try {
    await signIn("credentials", { senha: typeof senha === "string" ? senha : "", redirect: false });
  } catch (erro) {
    if (erro instanceof CredentialsSignin) {
      return { erro: erro.code === "muitas_tentativas" ? "muitas_tentativas" : "senha_incorreta" };
    }
    throw erro;
  }
  redirect("/area");
}

/** Encerra a sessão (apaga o cookie) e volta para /entrar. */
export async function sair(): Promise<void> {
  const sessao = await lerSessao();
  if (sessao) {
    const origem = await origemDaRequisicao();
    await transacao((tx) =>
      registrarAcao(tx, {
        acao: "login.saida",
        ator: { tipo: "usuario", usuarioId: sessao.usuarioId },
        entidade: "usuario",
        entidadeId: sessao.usuarioId,
        origem,
      }),
    );
  }
  await signOut({ redirect: false });
  redirect("/entrar");
}
