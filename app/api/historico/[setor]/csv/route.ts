// GET /api/historico/<injetora|montagem|teste>/csv?periodo=&medida= (SCRUM-62): o CSV do histórico do setor, com o
// mesmo recorte da tela (período e medida; a busca de dia do Teste não entra).
// - Tablet vinculado ao setor (cookie ou Authorization: Bearer), ou sessão de RH/Admin. Tablet de outro setor (ou da
//   TV) = 403; sem tablet e sem sessão = 401. Setor desconhecido = 404.
// - Período sem nenhum dia = 204, sem arquivo.
// - Cada arquivo gerado fica em `exportacao` (tipo `historico_setor`, formato `csv`), com o tablet ou o usuário.
// Nunca cacheada (os dias fechados vêm do cache da consulta; hoje é ao vivo).
import { connection } from "next/server";

import { AcessoNegado, exigirTablet, lerSessao } from "@/lib/auth/acesso";
import { historicoDoPeriodo } from "@/lib/consultas/historico";
import { transacao } from "@/lib/db/cliente";
import { exportacao } from "@/lib/db/schema";
import { gerarCsv } from "@/lib/dominio/historico-csv";
import { lerMedida, lerPeriodo, nomeDoArquivo, setorDoNomeNoArquivo } from "@/lib/dominio/historico";
import type { SetorId } from "@/lib/dominio/tablets";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };

const erro = (motivo: string, status: number) => Response.json({ erro: motivo }, { status, headers: SEM_CACHE });

type Quem = { tabletId: string; usuarioId: null } | { tabletId: null; usuarioId: string };

/** Tablet do setor, ou sessão de RH/Admin; senão a resposta de erro. */
async function quemPede(req: Request, setorId: SetorId): Promise<Quem | Response> {
  try {
    const aparelho = await exigirTablet(req);
    if (aparelho.setorId !== setorId) return erro("sem_permissao", 403);
    return { tabletId: aparelho.tabletId, usuarioId: null };
  } catch (e) {
    if (!(e instanceof AcessoNegado)) throw e;
  }
  const sessao = await lerSessao();
  if (!sessao) return erro("sem_tablet", 401);
  return { tabletId: null, usuarioId: sessao.usuarioId };
}

export async function GET(req: Request, ctx: RouteContext<"/api/historico/[setor]/csv">) {
  await connection();
  const setorId = setorDoNomeNoArquivo((await ctx.params).setor);
  if (!setorId) return erro("nao_encontrado", 404);

  const quem = await quemPede(req, setorId);
  if (quem instanceof Response) return quem;

  const url = new URL(req.url);
  const periodo = lerPeriodo(url.searchParams.get("periodo"));
  const medida = lerMedida(url.searchParams.get("medida"));
  const historico = await historicoDoPeriodo(setorId, periodo, medida);
  const arquivo = gerarCsv(historico);
  if (arquivo === null) return new Response(null, { status: 204, headers: SEM_CACHE });

  const nome = nomeDoArquivo(setorId, periodo, medida);
  try {
    await transacao((tx) =>
      tx.insert(exportacao).values({
        usuarioId: quem.usuarioId,
        tabletId: quem.tabletId,
        tipo: "historico_setor",
        formato: "csv",
        periodoDe: historico.de,
        periodoAte: historico.ate,
        medidaId: historico.medidaId,
        setores: [setorId],
        status: "pronto",
      }),
    );
  } catch (falha) {
    // O arquivo sai mesmo se o registro falhar: é leitura, e o registro é só o histórico de pedidos.
    console.error("historico/csv: falha ao registrar a exportação", falha);
  }

  return new Response(arquivo, {
    status: 200,
    headers: {
      ...SEM_CACHE,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nome}"`,
    },
  });
}
