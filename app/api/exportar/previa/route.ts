// POST /api/exportar/previa (SCRUM-82): a prévia do painel Exportar. Recebe os mesmos filtros de `gerarExportacao` e
// devolve os blocos que o arquivo teria, sem gravar nada. Só sessão de RH ou Admin. Nunca em cache.
import { connection } from "next/server";

import { AcessoNegado, exigirRH } from "@/lib/auth/acesso";
import { lerDadosDoRelatorio } from "@/lib/consultas/exportar";
import { erroDosFiltros, type FiltrosExportar, montarRelatorio, resolverPeriodo, rotuloDoPeriodo } from "@/lib/dominio/exportar";
import { diaDe } from "@/lib/dominio/tempo";
import { entradaExportar } from "@/lib/validacao/exportar";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };
const resposta = (corpo: unknown, status = 200) => Response.json(corpo, { status, headers: SEM_CACHE });

export async function POST(req: Request) {
  await connection();
  try {
    await exigirRH();
  } catch (e) {
    if (e instanceof AcessoNegado) return resposta({ erro: e.motivo }, 401);
    throw e;
  }
  const lido = entradaExportar.safeParse(await req.json().catch(() => null));
  if (!lido.success) return resposta({ erro: "dado_invalido" }, 400);
  const filtros: FiltrosExportar = lido.data;
  // Sem setor a prévia ainda existe (chip "Nenhum setor"); só o botão de baixar fica desabilitado no painel.
  const invalido = erroDosFiltros(filtros);
  if (invalido === "datas_invalidas") return resposta({ erro: invalido }, 400);

  const agora = new Date();
  const trecho = resolverPeriodo(filtros.periodo, diaDe(agora));
  if (!trecho) return resposta({ relatorio: null, periodo: rotuloDoPeriodo(filtros.periodo, null, 0) });
  const dados = await lerDadosDoRelatorio(trecho, { agora });
  return resposta({ relatorio: montarRelatorio(dados, filtros, trecho), geradoEm: agora.toISOString() });
}
