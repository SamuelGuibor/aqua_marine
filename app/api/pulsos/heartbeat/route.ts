// POST /api/pulsos/heartbeat (SCRUM-88): o sinal de vida do botão ESP32, a cada 30 s. Corpo:
// `{ firmware, rssi }`; autenticação `Authorization: Bearer <token do botão>`. É o que permite mostrar
// "Sem sinal" no Admin. Não cria pulso. Nunca cacheada.
import { connection } from "next/server";

import { tokenDoCabecalho } from "@/lib/auth/aparelho";
import type { Banco } from "@/lib/auth/banco";
import { segredoDosPulsos } from "@/lib/auth/token-botao";
import { comPool } from "@/lib/db/cliente";
import { receberHeartbeat } from "@/lib/dominio/pulsos";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

export async function POST(req: Request) {
  await connection();

  let corpo: unknown = null;
  try {
    corpo = await req.json();
  } catch {
    // Corpo que não é JSON: recusado (400) depois de conferir o token.
  }

  const token = tokenDoCabecalho(req.headers.get("authorization"));
  const saida = await comPool((banco) =>
    receberHeartbeat(banco as Banco, { token, corpo, segredo: segredoDosPulsos() }),
  );
  return Response.json(saida.corpo, { status: saida.status, headers: SEM_CACHE });
}
