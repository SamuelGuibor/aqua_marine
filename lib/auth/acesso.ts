// Checagem de acesso de verdade (SCRUM-34 e SCRUM-36). Só de servidor.
// O proxy.ts só olha o cookie; aqui a sessão é conferida no banco a cada chamada (usuário ativo e
// `senha_versao` igual à do cookie), e o token do tablet é procurado pelo hash.
// Leem cookies: nunca chame de dentro de `use cache`.
import { and, eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { dbLeitura, transacao } from "../db/cliente";
import { usuario } from "../db/schema";
import {
  COOKIE_TABLET,
  gravarAcessoDoVinculo,
  type TabletDoAparelho,
  tabletDoToken,
  tokenDoCabecalho,
} from "./aparelho";
import { auth } from "./auth";
import type { Tx } from "./banco";
import { ROTA_SETOR, type SetorId } from "../dominio/tablets";
import { acessoAoSetor } from "./destino";
import type { Papel } from "./login";

export type { Papel } from "./login";
export type { TabletDoAparelho } from "./aparelho";

export type Sessao = { usuarioId: string; nome: string; papel: Papel };

export type MotivoAcessoNegado = "sem_sessao" | "sem_permissao" | "sem_tablet";

/** Lançado por `exigir*` (Server Action e Route Handler); as páginas usam `paginaExige*`. */
export class AcessoNegado extends Error {
  readonly motivo: MotivoAcessoNegado;
  constructor(motivo: MotivoAcessoNegado) {
    super(`Acesso negado (${motivo}).`);
    this.name = "AcessoNegado";
    this.motivo = motivo;
  }
}

/** Para onde a página manda quem tinha cookie mas a sessão não vale mais: o proxy apaga o cookie. */
export const ENTRAR_SESSAO_ENCERRADA = "/entrar?sessao=encerrada";

/** O que vem do cookie de sessão (JWT do Auth.js). */
export type DadosDoCookie = { usuarioId?: string; senhaVersao?: number };

/**
 * A sessão, se o usuário do cookie continua ativo e com a mesma `senha_versao`.
 * Trocar a senha ou desativar derruba as sessões antigas na próxima requisição.
 */
export async function conferirSessao(
  leitor: Pick<Tx, "select">,
  dados: DadosDoCookie | null | undefined,
): Promise<Sessao | null> {
  if (!dados?.usuarioId || typeof dados.senhaVersao !== "number") return null;
  const [linha] = await leitor
    .select({ usuarioId: usuario.id, nome: usuario.nome, papel: usuario.papel })
    .from(usuario)
    .where(
      and(
        eq(usuario.id, dados.usuarioId),
        eq(usuario.ativo, true),
        eq(usuario.senhaVersao, dados.senhaVersao),
      ),
    )
    .limit(1);
  return linha ?? null;
}

/** `admin` passa em tudo que `rh` passa. */
export function papelPermite(papel: Papel, exigido: Papel): boolean {
  return exigido === "rh" ? papel === "rh" || papel === "admin" : papel === "admin";
}

type Leitura = { sessao: Sessao | null; tinhaCookie: boolean };

// Uma leitura por requisição, mesmo com várias chamadas na mesma página.
const lerSessaoDaRequisicao = cache(async (): Promise<Leitura> => {
  // O Auth.js e a conferência usam o relógio: só com requisição de verdade, nunca no prerender.
  await connection();
  const dados = await auth();
  if (!dados?.usuarioId) return { sessao: null, tinhaCookie: false };
  return { sessao: await conferirSessao(dbLeitura(), dados), tinhaCookie: true };
});

/** A sessão conferida no banco, ou nulo. */
export async function lerSessao(): Promise<Sessao | null> {
  return (await lerSessaoDaRequisicao()).sessao;
}

async function exigir(papel: Papel): Promise<Sessao> {
  const sessao = await lerSessao();
  if (!sessao) throw new AcessoNegado("sem_sessao");
  if (!papelPermite(sessao.papel, papel)) throw new AcessoNegado("sem_permissao");
  return sessao;
}

/** Para Server Action e Route Handler: lança `AcessoNegado`. */
export function exigirRH(): Promise<Sessao> {
  return exigir("rh");
}

/** Para Server Action e Route Handler: lança `AcessoNegado`. */
export function exigirAdmin(): Promise<Sessao> {
  return exigir("admin");
}

async function paginaExige(papel: Papel): Promise<Sessao> {
  const { sessao, tinhaCookie } = await lerSessaoDaRequisicao();
  if (!sessao) redirect(tinhaCookie ? ENTRAR_SESSAO_ENCERRADA : "/entrar");
  if (!papelPermite(sessao.papel, papel)) redirect("/area");
  return sessao;
}

/** Para página: sem sessão vai para /entrar. */
export function paginaExigeRH(): Promise<Sessao> {
  return paginaExige("rh");
}

/** Para página: sem sessão vai para /entrar; papel `rh` vai para /area. */
export function paginaExigeAdmin(): Promise<Sessao> {
  return paginaExige("admin");
}

/** Valor de um cookie no cabeçalho `Cookie` de uma requisição. */
function cookieDaRequisicao(req: Request, nome: string): string | null {
  for (const parte of (req.headers.get("cookie") ?? "").split(";")) {
    const [chave, ...valor] = parte.trim().split("=");
    if (chave === nome) return decodeURIComponent(valor.join("="));
  }
  return null;
}

/** O token do aparelho: `Authorization: Bearer` primeiro, depois o cookie `aquapulse_tablet`. */
export async function tokenDoAparelho(req?: Request): Promise<string | null> {
  if (req) {
    return tokenDoCabecalho(req.headers.get("authorization")) ?? cookieDaRequisicao(req, COOKIE_TABLET);
  }
  const doCabecalho = tokenDoCabecalho((await headers()).get("authorization"));
  return doCabecalho ?? (await cookies()).get(COOKIE_TABLET)?.value ?? null;
}

async function tabletDaRequisicao(token: string | null): Promise<TabletDoAparelho | null> {
  await connection();
  const agora = new Date();
  return tabletDoToken(dbLeitura(), token, agora, (vinculoId) =>
    transacao((tx) => gravarAcessoDoVinculo(tx, vinculoId, agora)),
  );
}

/**
 * O tablet do aparelho, pelo `Authorization: Bearer` ou pelo cookie `aquapulse_tablet`.
 * Recusa token revogado, inexistente ou de tablet arquivado (lança `AcessoNegado("sem_tablet")`).
 */
export async function exigirTablet(req?: Request): Promise<TabletDoAparelho> {
  const aparelho = await tabletDaRequisicao(await tokenDoAparelho(req));
  if (!aparelho) throw new AcessoNegado("sem_tablet");
  return aparelho;
}

// Uma leitura por requisição: o layout da Fábrica e a tela do setor perguntam os dois.
const lerTabletDoCookie = cache(async (): Promise<TabletDoAparelho | null> =>
  tabletDaRequisicao((await cookies()).get(COOKIE_TABLET)?.value ?? null),
);

/** Para a Área, o Configurar tablet e a Fábrica: o tablet deste aparelho (cookie), ou nulo. */
export async function lerTabletDoAparelho(): Promise<TabletDoAparelho | null> {
  return lerTabletDoCookie();
}

/**
 * Para o layout de /fabrica (SCRUM-45): tablet vinculado ou sessão válida; sem nenhum dos dois, /entrar.
 * Quem tinha cookie de sessão que não vale mais vai para /entrar?sessao=encerrada (o proxy apaga o cookie).
 */
export async function paginaExigeFabrica(): Promise<void> {
  if (await lerTabletDoAparelho()) return;
  const { sessao, tinhaCookie } = await lerSessaoDaRequisicao();
  if (!sessao) redirect(tinhaCookie ? ENTRAR_SESSAO_ENCERRADA : "/entrar");
}

/**
 * Para as telas de setor (SCRUM-45): `registrar` (tablet vinculado ao setor) ou `leitura` (sessão de RH/Admin,
 * ou tablet da TV). Tablet de outro setor é levado para o dele; sem tablet e sem sessão, /entrar.
 */
export async function paginaAcessoAoSetor(setorId: SetorId): Promise<{ modo: "registrar" | "leitura" }> {
  const aparelho = await lerTabletDoAparelho();
  const { sessao, tinhaCookie } = await lerSessaoDaRequisicao();
  const acesso = acessoAoSetor(setorId, { tablet: aparelho, temSessao: Boolean(sessao) }, (s) => ROTA_SETOR[s as SetorId]);
  if (acesso.modo === "redirecionar") {
    redirect(acesso.destino === "/entrar" && tinhaCookie ? ENTRAR_SESSAO_ENCERRADA : acesso.destino);
  }
  return { modo: acesso.modo };
}
