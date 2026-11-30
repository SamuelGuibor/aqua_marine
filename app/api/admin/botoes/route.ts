// GET /api/admin/botoes (SCRUM-89): a lista de botões para a tela de Admin atualizar sozinha (situação e último
// pulso). Só sessão de administrador. Nunca cacheada. Nenhum token sai por aqui.
import { connection } from "next/server";

import { painelDeBotoes } from "@/components/admin/botoes-tela";
import { AcessoNegado, exigirAdmin } from "@/lib/auth/acesso";
import { dadosDosBotoes } from "@/lib/consultas/botoes";
import { dbLeitura } from "@/lib/db/cliente";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

export async function GET() {
  await connection();
  try {
    await exigirAdmin();
  } catch (erro) {
    if (!(erro instanceof AcessoNegado)) throw erro;
    const status = erro.motivo === "sem_permissao" ? 403 : 401;
    return Response.json({ erro: erro.motivo }, { status, headers: SEM_CACHE });
  }
  const dados = await dadosDosBotoes(dbLeitura());
  return Response.json(painelDeBotoes(dados, new Date()), { headers: SEM_CACHE });
}
