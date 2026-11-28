// Vincula este aparelho a um cadastro de tablet (SCRUM-36). Pedido do Configurar tablet (SCRUM-42).
// Corpo `{ codigo }`; exige sessão no cookie. O token vai no cookie httpOnly e uma vez no corpo,
// para o aparelho guardar e mandar como `Authorization: Bearer` na fila. Nunca é logado.
import { revalidateTag } from "next/cache";
import { origemDosCabecalhos } from "@/lib/auditoria/origem";
import { lerSessao } from "@/lib/auth/acesso";
import { COOKIE_TABLET, VALIDADE_COOKIE_TABLET_S, vincularAparelho } from "@/lib/auth/aparelho";
import { transacao } from "@/lib/db/cliente";

const STATUS = { sem_sessao: 401, nao_encontrado: 404, muitas_tentativas: 429 } as const;

async function codigoDoCorpo(req: Request): Promise<string> {
  try {
    const corpo = (await req.json()) as { codigo?: unknown } | null;
    return typeof corpo?.codigo === "string" ? corpo.codigo : "";
  } catch {
    return "";
  }
}

export async function POST(req: Request) {
  const origem = origemDosCabecalhos(req.headers);
  const codigo = await codigoDoCorpo(req);
  const sessao = await lerSessao();

  const resultado = await transacao((tx) =>
    vincularAparelho(tx, { codigo, usuarioId: sessao?.usuarioId ?? null, origem }),
  );

  if (!resultado.ok) {
    return Response.json({ erro: resultado.erro }, { status: STATUS[resultado.erro], headers: { "Cache-Control": "no-store" } });
  }

  // Sem servir a lista velha: a próxima abertura de Admin › Tablets já mostra a situação nova.
  revalidateTag("config:tablets", { expire: 0 });
  const resposta = Response.json(
    { token: resultado.token, tablet: resultado.tablet },
    { headers: { "Cache-Control": "no-store" } },
  );
  resposta.headers.append(
    "Set-Cookie",
    [
      `${COOKIE_TABLET}=${resultado.token}`,
      "Path=/",
      `Max-Age=${VALIDADE_COOKIE_TABLET_S}`,
      "HttpOnly",
      "SameSite=Lax",
      ...(process.env.NODE_ENV === "production" ? ["Secure"] : []),
    ].join("; "),
  );
  return resposta;
}
