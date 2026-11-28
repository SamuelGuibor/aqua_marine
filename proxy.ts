import NextAuth, { type NextAuthRequest } from "next-auth";
import { type NextFetchEvent, type NextMiddleware, type NextRequest, NextResponse } from "next/server";
import { configBase } from "@/lib/auth/config";
import { COOKIE_SESSAO, COOKIE_TABLET } from "@/lib/auth/cookies";

// O único proxy.ts do projeto (o Next aceita só um).
//
// /api/health é pública (o monitor de fora do ar chama sem sessão): fica fora do matcher.
//
// Páginas de desenvolvimento (/dev/*): só existem com GALERIA_TELAS=ligada, que fica no
// .env.local e no Preview da Vercel, nunca em Production. A resposta 404 é dada aqui porque,
// com cacheComponents, um notFound() dentro da página sairia com status 200.
//
// Acesso (SCRUM-34/36): aqui é só a checagem rápida do cookie (assinatura e validade do JWT, sem
// banco). A de verdade (usuário ativo, `senha_versao`, papel, token do tablet) é `exigir*` e
// `paginaExige*` (lib/auth/acesso.ts), dentro de cada página, ação e rota.

const PROTEGIDAS = ["/area", "/rh", "/admin", "/configurar-tablet"];

// O Auth.js sem o provedor de senha: confere o cookie e o regrava com validade nova (12 h desde o
// último uso). Sem AUTH_SECRET a sessão sai nula (falha fechada).
const { auth } = NextAuth(configBase);

const protegida = (caminho: string) =>
  PROTEGIDAS.some((base) => caminho === base || caminho.startsWith(`${base}/`));

const ir = (req: NextRequest, caminho: string) => NextResponse.redirect(new URL(caminho, req.url));

// Tipado como middleware para o Auth.js escolher a forma de proxy (e não a de Route Handler).
type Regras = (req: NextAuthRequest, evento: NextFetchEvent) => ReturnType<NextMiddleware>;

const regras: Regras = (req) => {
  const { pathname } = req.nextUrl;
  const temSessao = Boolean(req.auth?.usuarioId);

  if (pathname === "/") {
    // Tablet vinculado: a página / confere o token no banco e manda para o setor dele.
    if (req.cookies.has(COOKIE_TABLET)) return NextResponse.next();
    return ir(req, temSessao ? "/area" : "/entrar");
  }
  if (pathname === "/entrar") return temSessao ? ir(req, "/area") : NextResponse.next();
  if (protegida(pathname) && !temSessao) return ir(req, "/entrar");
  return NextResponse.next();
};

const lerSessao = auth(regras);

// Ao ler a sessão, o Auth.js também grava os cookies de CSRF e de callback, que a tela não usa
// (a entrada é por Server Action). Sem eles a resposta fica só com o cookie de sessão renovado.
const RUIDO = /^(__Host-|__Secure-)?authjs\.(csrf-token|callback-url)=/;

async function comSessao(req: NextRequest, evento: NextFetchEvent) {
  const resposta = (await lerSessao(req, evento)) as Response;
  const manter = resposta.headers.getSetCookie().filter((c) => !RUIDO.test(c));
  resposta.headers.delete("set-cookie");
  for (const c of manter) resposta.headers.append("set-cookie", c);
  return resposta;
}

/**
 * A página manda para /entrar?sessao=encerrada quem tem cookie válido mas a sessão não vale mais
 * no banco (senha trocada, usuário desativado). Sem apagar o cookie aqui, /entrar voltaria para
 * /area e daria volta sem fim.
 */
function encerrarSessao(req: NextRequest) {
  const resposta = NextResponse.next();
  for (const { name } of req.cookies.getAll()) {
    if (!COOKIE_SESSAO.test(name)) continue;
    // Cookie `__Secure-` só é aceito (e apagado) com o atributo Secure.
    resposta.cookies.set(name, "", {
      path: "/",
      maxAge: 0,
      httpOnly: true,
      sameSite: "lax",
      secure: name.startsWith("__Secure-"),
    });
  }
  return resposta;
}

export function proxy(req: NextRequest, evento: NextFetchEvent) {
  const { pathname, searchParams } = req.nextUrl;

  if (pathname === "/dev" || pathname.startsWith("/dev/")) {
    if (process.env.GALERIA_TELAS !== "ligada") {
      return new NextResponse("Não encontrado", { status: 404 });
    }
    return NextResponse.next();
  }

  // Server Action é POST na rota da página e quem confere é a própria ação. Aqui nem se lê a
  // sessão: a renovação do cookie competiria com o cookie que `entrar` grava e `sair` apaga.
  if (req.method !== "GET" && req.method !== "HEAD") return NextResponse.next();

  if (pathname === "/entrar" && searchParams.get("sessao") === "encerrada") {
    return encerrarSessao(req);
  }

  return comSessao(req, evento);
}

export const config = {
  matcher: ["/", "/entrar", "/area", "/rh/:path*", "/admin/:path*", "/configurar-tablet", "/dev/:path*"],
};
