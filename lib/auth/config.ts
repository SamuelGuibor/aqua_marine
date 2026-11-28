// Configuração do Auth.js que não toca o banco nem o argon2: o proxy.ts usa esta (só confere e
// renova o cookie); `auth.ts` acrescenta o provedor de senha. Sem segredo no build: o Auth.js só
// lê AUTH_SECRET quando atende uma requisição.
import type { NextAuthConfig } from "next-auth";
import type { Papel } from "./login";

declare module "next-auth" {
  interface User {
    papel?: Papel;
    senhaVersao?: number;
  }
  interface Session {
    usuarioId?: string;
    papel?: Papel;
    senhaVersao?: number;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    usuarioId?: string;
    papel?: Papel;
    senhaVersao?: number;
  }
}

const DOZE_HORAS = 12 * 60 * 60;

export const configBase = {
  // A Vercel (e o `next start` local) ficam atrás de proxy: o host vem do X-Forwarded-Host.
  trustHost: true,
  pages: { signIn: "/entrar" },
  session: {
    strategy: "jwt",
    // 12 h desde o último uso: o proxy relê a sessão a cada página e o Auth.js regrava o cookie
    // com validade nova (no JWT o `updateAge` não se aplica; fica explícito para quem ler).
    maxAge: DOZE_HORAS,
    updateAge: 0,
  },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      // `user` só vem no momento da entrada (o que o `authorize` devolveu).
      if (user?.id && user.papel && user.senhaVersao !== undefined) {
        token.usuarioId = user.id;
        token.papel = user.papel;
        token.senhaVersao = user.senhaVersao;
      }
      return token;
    },
    session({ session, token }) {
      session.usuarioId = token.usuarioId;
      session.papel = token.papel;
      session.senhaVersao = token.senhaVersao;
      return session;
    },
  },
  logger: {
    // O Auth.js loga todo erro com a pilha. Senha errada e cookie vencido ou adulterado não são
    // erro do servidor. Nunca loga o corpo da requisição (é onde está a senha).
    // `type` e não `name`: no build o nome da classe sai minificado.
    error(erro) {
      const tipo = (erro as { type?: string }).type ?? erro.name;
      if (tipo === "CredentialsSignin" || tipo === "JWTSessionError") return;
      console.error(`[auth] ${tipo}: ${erro.message}`);
    },
    warn() {},
    debug() {},
  },
} satisfies NextAuthConfig;
