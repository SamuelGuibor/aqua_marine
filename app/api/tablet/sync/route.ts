// POST /api/tablet/sync (SCRUM-38): a porta única de escrita do tablet. Recebe a fila em lotes de até 100
// itens (`{ enviadoEm, appVersao, itens[] }`) e responde o resultado de cada um, a hora do servidor e a
// versão do setor. Route Handler, não Server Action: a URL não muda entre deploys, e um item da fila pode
// atravessar um deploy. Só tablet vinculado (cookie ou `Authorization: Bearer`). Nunca cacheada.
import { revalidateTag } from "next/cache";
import { connection } from "next/server";

import { tokenDoAparelho } from "@/lib/auth/acesso";
import { perfilDaInvalidacao } from "@/lib/cache/tags";
import { comPool } from "@/lib/db/cliente";
import { type Banco, sincronizar } from "@/lib/dominio/aplicar-operacao";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

export async function POST(req: Request) {
  await connection();

  let corpo: unknown = null;
  try {
    corpo = await req.json();
  } catch {
    // Corpo que não é JSON: o envelope é recusado abaixo (400), depois de conferir o tablet.
  }

  const token = await tokenDoAparelho(req);
  const saida = await comPool((banco) => sincronizar(banco as Banco, { token, corpo }));

  // Só dia anterior a hoje (ou dia que fechou) está em cache; "hoje" é sempre lido ao vivo.
  for (const tag of saida.invalidar) revalidateTag(tag, perfilDaInvalidacao(tag));
  return Response.json(saida.corpo, { status: saida.status, headers: SEM_CACHE });
}
