// GET /api/agora?v= (SCRUM-39): o resumo dos 3 setores para Área, Fábrica, RH · Agora e Mesas.
// Aceita sessão de RH/Admin ou tablet vinculado (cookie ou Authorization: Bearer); sem nenhum, 401.
// Com `?v=` igual à versão atual responde só `{ mudou: false }`. Nunca cacheada.
import { connection } from "next/server";

import { AcessoNegado, exigirTablet, lerSessao } from "@/lib/auth/acesso";
import { resumoAgoraSeMudou } from "@/lib/consultas/agora";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

async function autorizado(req: Request): Promise<boolean> {
  if (await lerSessao()) return true;
  try {
    await exigirTablet(req);
    return true;
  } catch (erro) {
    if (erro instanceof AcessoNegado) return false;
    throw erro;
  }
}

export async function GET(req: Request) {
  // Daqui para baixo só roda com uma requisição de verdade: o build não pré-renderiza.
  await connection();

  if (!(await autorizado(req))) {
    return Response.json({ erro: "sem_sessao" }, { status: 401, headers: SEM_CACHE });
  }

  const v = new URL(req.url).searchParams.get("v");
  const resultado = await resumoAgoraSeMudou(v);
  const corpo = "mudou" in resultado ? resultado : { mudou: true as const, ...resultado };
  return Response.json(corpo, { headers: SEM_CACHE });
}
