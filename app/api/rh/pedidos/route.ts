// GET /api/rh/pedidos?v= (SCRUM-74): a consulta da tela RH · Pedidos e estoque para o polling de 30 s.
// Só sessão de RH/Admin; sem ela, 401. Com `?v=` igual à versão atual responde só `{ mudou: false }`.
// A leitura vem de `pedidosEEstoque` (`use cache`, tags `estoque` e `op`); a resposta HTTP nunca é cacheada.
import { connection } from "next/server";

import { lerSessao, papelPermite } from "@/lib/auth/acesso";
import { pedidosEEstoqueSeMudou } from "@/lib/consultas/pedidos";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

export async function GET(req: Request) {
  await connection();
  const sessao = await lerSessao();
  if (!sessao || !papelPermite(sessao.papel, "rh")) {
    return Response.json({ erro: "sem_sessao" }, { status: 401, headers: SEM_CACHE });
  }
  const resultado = await pedidosEEstoqueSeMudou(new URL(req.url).searchParams.get("v"));
  const corpo = "mudou" in resultado ? resultado : { mudou: true as const, ...resultado };
  return Response.json(corpo, { headers: SEM_CACHE });
}
