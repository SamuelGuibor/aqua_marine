// GET /api/rh/registro?setor=inj&dia=2026-11-09 (SCRUM-73): o registro aberto do RH · Desempenho (um setor num dia
// anterior a hoje), em cache pela tag do dia. Só sessão de RH ou Admin; `podeCorrigir` para os dois (o RH
// também corrige pacotes e números de cada operadora; a action confere de novo).
import { connection } from "next/server";

import { AcessoNegado, exigirRH } from "@/lib/auth/acesso";
import { registroDoDia } from "@/lib/consultas/desempenho";
import { diaDe } from "@/lib/dominio/tempo";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

export async function GET(req: Request) {
  await connection();
  try {
    await exigirRH();
  } catch (erro) {
    if (erro instanceof AcessoNegado) return Response.json({ erro: erro.motivo }, { status: 401, headers: SEM_CACHE });
    throw erro;
  }
  const busca = new URL(req.url).searchParams;
  const setor = busca.get("setor");
  const dia = busca.get("dia") ?? "";
  const agora = new Date();
  if ((setor !== "inj" && setor !== "mon" && setor !== "tes") || !/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia >= diaDe(agora)) {
    return Response.json({ erro: "invalido" }, { status: 400, headers: SEM_CACHE });
  }
  const registro = await registroDoDia(setor, dia, { agora });
  return Response.json({ registro, podeCorrigir: true }, { headers: SEM_CACHE });
}
