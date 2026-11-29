// GET /api/cron/fechar-dia (SCRUM-44): fecha sozinho todo dia que ficou aberto. Chamada pelo Vercel Cron
// às 03:05 UTC (00:05 em São Paulo; ver vercel.json), com `Authorization: Bearer CRON_SECRET`.
// O "dia anterior" é calculado em America/Sao_Paulo, nunca pelo relógio do servidor. Nunca cacheada.
import { revalidateTag } from "next/cache";
import { connection } from "next/server";

import { cronAutorizado } from "@/lib/auth/cron";
import { perfilDaInvalidacao } from "@/lib/cache/tags";
import type { Banco } from "@/lib/auth/banco";
import { comPool } from "@/lib/db/cliente";
import { fecharDiasAbertos } from "@/lib/dominio/jornada";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

export async function GET(req: Request) {
  await connection();
  if (!cronAutorizado(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ erro: "nao_autorizado" }, { status: 401, headers: SEM_CACHE });
  }

  const { fechados, invalidar } = await comPool((banco) => fecharDiasAbertos(banco as Banco));
  // Os números do dia não mudam; muda a situação ("Dia fechado") nas leituras em cache.
  for (const tag of invalidar) revalidateTag(tag, perfilDaInvalidacao(tag));
  return Response.json({ fechados }, { headers: SEM_CACHE });
}
