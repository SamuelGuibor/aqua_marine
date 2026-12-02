// GET /api/rh/metas (SCRUM-80): os dados que o painel Metas lê ao abrir. Só sessão de RH ou Admin; nunca em cache.
import { connection } from "next/server";

import { AcessoNegado, exigirRH } from "@/lib/auth/acesso";
import { lerPainelMetas } from "@/lib/consultas/metas-painel";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

export async function GET() {
  await connection();
  try {
    await exigirRH();
  } catch (erro) {
    if (erro instanceof AcessoNegado) return Response.json({ erro: erro.motivo }, { status: 401, headers: SEM_CACHE });
    throw erro;
  }
  return Response.json(await lerPainelMetas(), { headers: SEM_CACHE });
}
