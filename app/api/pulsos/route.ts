// POST /api/pulsos (SCRUM-88): os apertos dos botões ESP32 das mesas, um ou vários por chamada (a fila que o
// aparelho guardou sem Wi-Fi). Corpo: `[{ boot_id, seq, atraso_ms, desde_anterior_ms? }]`; autenticação
// `Authorization: Bearer <token do botão>`. Route Handler, não Server Action: o endereço está gravado no
// firmware e não muda entre deploys. Nunca cacheada. As regras ficam em lib/dominio/pulsos.ts.
import { revalidateTag } from "next/cache";
import { connection } from "next/server";

import { tokenDoCabecalho } from "@/lib/auth/aparelho";
import type { Banco } from "@/lib/auth/banco";
import { segredoDosPulsos } from "@/lib/auth/token-botao";
import { perfilDaInvalidacao } from "@/lib/cache/tags";
import { comPool } from "@/lib/db/cliente";
import { receberPulsos } from "@/lib/dominio/pulsos";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

export async function POST(req: Request) {
  await connection();
  // A hora de chegada é a do começo da chamada: o banco não entra na conta da hora do aperto.
  const agora = new Date();

  let corpo: unknown = null;
  try {
    corpo = await req.json();
  } catch {
    // Corpo que não é JSON: recusado (400) depois de conferir o token.
  }

  const token = tokenDoCabecalho(req.headers.get("authorization"));
  const saida = await comPool((banco) =>
    receberPulsos(banco as Banco, { token, corpo, segredo: segredoDosPulsos(), agora }),
  );

  // Só pulso de dia anterior mexe em dado em cache; "hoje" é sempre lido ao vivo.
  for (const tag of saida.invalidar) revalidateTag(tag, perfilDaInvalidacao(tag));
  return Response.json(saida.corpo, { status: saida.status, headers: SEM_CACHE });
}
