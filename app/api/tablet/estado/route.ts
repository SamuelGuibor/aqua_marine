// GET /api/tablet/estado?v= (SCRUM-39): o estado do setor do tablet (Injetora, Montagem, Mesas, Teste).
// Só tablet vinculado (cookie ou Authorization: Bearer), e só o setor dele; sessão de RH sem tablet = 401.
// Com `?v=` igual à versão atual responde só `{ mudou: false }`. Nunca cacheada.
import { connection } from "next/server";

import { AcessoNegado, exigirTablet } from "@/lib/auth/acesso";
import { estadoDoSetorSeMudou } from "@/lib/consultas/setor";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

export async function GET(req: Request) {
  // Daqui para baixo só roda com uma requisição de verdade: o build não pré-renderiza.
  await connection();

  let setorId;
  try {
    ({ setorId } = await exigirTablet(req));
  } catch (erro) {
    if (!(erro instanceof AcessoNegado)) throw erro;
    const status = erro.motivo === "sem_permissao" ? 403 : 401;
    return Response.json({ erro: erro.motivo }, { status, headers: SEM_CACHE });
  }
  // Tablet sem setor (modo TV): não há estado de setor para ele.
  if (!setorId) {
    return Response.json({ erro: "sem_setor" }, { status: 403, headers: SEM_CACHE });
  }

  const v = new URL(req.url).searchParams.get("v");
  const resultado = await estadoDoSetorSeMudou(setorId, v);
  const corpo = "mudou" in resultado ? resultado : { mudou: true as const, ...resultado };
  return Response.json(corpo, { headers: SEM_CACHE });
}
