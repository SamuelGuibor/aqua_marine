// Auth.js v5 com o provedor de senha (SCRUM-34). Só de servidor.
// A tela tem só o campo "senha": o `authorize` descobre o usuário pela senha (ver `login.ts`).
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { origemDosCabecalhos } from "../auditoria/origem";
import { transacao } from "../db/cliente";
import { configBase } from "./config";
import { autenticarPorSenha } from "./login";

/** Erro próprio para a tela mostrar "muitas tentativas" (o `code` chega em `entrar`). */
export class MuitasTentativas extends CredentialsSignin {
  code = "muitas_tentativas";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...configBase,
  providers: [
    Credentials({
      credentials: { senha: { type: "password" } },
      async authorize(credenciais, requisicao) {
        const senha = typeof credenciais?.senha === "string" ? credenciais.senha : "";
        const origem = origemDosCabecalhos(requisicao.headers);
        const resultado = await transacao((tx) => autenticarPorSenha(tx, { senha, origem }));
        if (resultado.ok) {
          const { id, nome, papel, senhaVersao } = resultado.usuario;
          return { id, name: nome, papel, senhaVersao };
        }
        if (resultado.erro === "muitas_tentativas") throw new MuitasTentativas();
        return null;
      },
    }),
  ],
});
