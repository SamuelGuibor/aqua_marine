// GET /api/tablet/estado?v= (SCRUM-39): o estado do setor (Injetora, Montagem, Mesas, Teste).
// - Tablet vinculado a um setor (cookie ou Authorization: Bearer): o setor dele; `?setor=` de outro = 403.
// - Sessão de RH/Admin, ou tablet da TV, com `?setor=inj|mon|tes`: o mesmo estado, só leitura (as escritas
//   continuam exigindo o tablet do setor). Sem `?setor=` válido = 400.
// - Sem tablet e sem sessão: 401.
// Com `?v=` igual à versão atual responde só `{ mudou: false }`. Nunca cacheada.
import { connection } from "next/server";

import { AcessoNegado, exigirTablet, lerSessao } from "@/lib/auth/acesso";
import { estadoDoSetorSeMudou } from "@/lib/consultas/setor";
import type { SetorId } from "@/lib/dominio/tablets";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };
const SETORES: readonly string[] = ["inj", "mon", "tes"];

const erro = (motivo: string, status: number) => Response.json({ erro: motivo }, { status, headers: SEM_CACHE });

export async function GET(req: Request) {
  // Daqui para baixo só roda com uma requisição de verdade: o build não pré-renderiza.
  await connection();

  const url = new URL(req.url);
  const pedido = url.searchParams.get("setor");
  const setorPedido = pedido !== null && SETORES.includes(pedido) ? (pedido as SetorId) : null;

  let setorId: SetorId | null = null;
  try {
    const aparelho = await exigirTablet(req);
    if (aparelho.setorId) {
      if (pedido !== null && pedido !== aparelho.setorId) return erro("sem_permissao", 403);
      setorId = aparelho.setorId;
    } else if (!setorPedido) {
      // Tablet da TV sem `?setor=`: não há estado de setor para ele.
      return erro("sem_setor", 403);
    } else {
      setorId = setorPedido;
    }
  } catch (e) {
    if (!(e instanceof AcessoNegado)) throw e;
    // Sem tablet e sem sessão: 401 como antes (`sem_tablet`).
    if (!(await lerSessao())) return erro(e.motivo, 401);
    if (!setorPedido) return erro("dado_invalido", 400);
    setorId = setorPedido;
  }

  const resultado = await estadoDoSetorSeMudou(setorId, url.searchParams.get("v"));
  const corpo = "mudou" in resultado ? resultado : { mudou: true as const, ...resultado };
  return Response.json(corpo, { headers: SEM_CACHE });
}
