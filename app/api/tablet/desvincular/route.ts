// "Usar outro ID" (SCRUM-36): o aparelho revoga o próprio vínculo e apaga o cookie.
// Token pelo cookie `aquapulse_tablet` ou `Authorization: Bearer`.
import { revalidateTag } from "next/cache";
import { origemDosCabecalhos } from "@/lib/auditoria/origem";
import { AcessoNegado, exigirTablet } from "@/lib/auth/acesso";
import { COOKIE_TABLET, desvincularAparelho } from "@/lib/auth/aparelho";
import { transacao } from "@/lib/db/cliente";

export async function POST(req: Request) {
  let aparelho;
  try {
    aparelho = await exigirTablet(req);
  } catch (erro) {
    if (erro instanceof AcessoNegado) {
      return Response.json({ erro: "sem_tablet" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    throw erro;
  }

  const origem = origemDosCabecalhos(req.headers);
  await transacao((tx) => desvincularAparelho(tx, { aparelho, origem }));
  // Sem servir a lista velha: a próxima abertura de Admin › Tablets já mostra a situação nova.
  revalidateTag("config:tablets", { expire: 0 });

  const resposta = Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  resposta.headers.append("Set-Cookie", `${COOKIE_TABLET}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
  return resposta;
}
