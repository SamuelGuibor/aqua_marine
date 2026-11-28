// POST /api/tablet/montagem (SCRUM-53, SCRUM-55): as escritas do painel de Mesas e da gaveta de Operadoras
// (operadora e medida da mesa, nova mesa, corrigir quantidade, nova operadora, remover operadora).
// Só tablet vinculado à Montagem (cookie ou `Authorization: Bearer`); outro setor = 403. Exige conexão
// (não entra na fila offline). A regra mora em `executarAcaoMontagem`; aqui só autentica e chama. Nunca cacheada.
import { connection } from "next/server";

import { AcessoNegado, exigirTablet } from "@/lib/auth/acesso";
import { comPool } from "@/lib/db/cliente";
import type { Banco } from "@/lib/auth/banco";
import { executarAcaoMontagem } from "@/lib/dominio/montagem-escrita";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

export async function POST(req: Request) {
  await connection();

  let aparelho;
  try {
    aparelho = await exigirTablet(req);
  } catch (erro) {
    if (!(erro instanceof AcessoNegado)) throw erro;
    return Response.json({ ok: false, erro: erro.motivo }, { status: 401, headers: SEM_CACHE });
  }
  if (aparelho.setorId !== "mon") {
    return Response.json({ ok: false, erro: "outro_setor" }, { status: 403, headers: SEM_CACHE });
  }

  let corpo: unknown = null;
  try {
    corpo = await req.json();
  } catch {
    // Corpo que não é JSON: recusado na validação (400).
  }

  const saida = await comPool((banco) =>
    executarAcaoMontagem(banco as Banco, { corpo, tabletId: aparelho.tabletId, vinculoId: aparelho.vinculoId }),
  );
  return Response.json(saida.corpo, { status: saida.status, headers: SEM_CACHE });
}
