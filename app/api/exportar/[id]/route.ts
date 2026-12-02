// GET /api/exportar/<id> (SCRUM-81): baixa o arquivo (CSV ou Excel) de uma linha de `exportacao`, refeito dos mesmos
// filtros e período. Só sessão de RH ou Admin; sem sessão = 401 e nenhum arquivo. Nunca em cache.
import { eq } from "drizzle-orm";
import { connection } from "next/server";

import { AcessoNegado, exigirRH } from "@/lib/auth/acesso";
import { dbLeitura } from "@/lib/db/cliente";
import { exportacao, medida } from "@/lib/db/schema";
import { type FiltrosExportar, SECOES, TIPOS_EXPORTAR } from "@/lib/dominio/exportar";
import { gerarArquivo } from "@/lib/exportar/gerar";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };
const erro = (motivo: string, status: number) => Response.json({ erro: motivo }, { status, headers: SEM_CACHE });

export async function GET(_req: Request, ctx: RouteContext<"/api/exportar/[id]">) {
  await connection();
  try {
    await exigirRH();
  } catch (e) {
    if (e instanceof AcessoNegado) return erro(e.motivo, 401);
    throw e;
  }
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return erro("nao_encontrado", 404);
  const db = dbLeitura();
  const [linha] = await db.select().from(exportacao).where(eq(exportacao.id, id));
  if (!linha || linha.status !== "pronto" || linha.formato === "pdf") return erro("nao_encontrado", 404);
  if (!(TIPOS_EXPORTAR as readonly string[]).includes(linha.tipo)) return erro("nao_encontrado", 404);

  let comprimento: number | null = null;
  if (linha.medidaId !== null) {
    const [m] = await db.select({ c: medida.comprimentoM }).from(medida).where(eq(medida.id, linha.medidaId));
    comprimento = m ? Number(m.c) : null;
  }
  const trecho = { de: String(linha.periodoDe), ate: String(linha.periodoAte) };
  const filtros: FiltrosExportar = {
    tipo: linha.tipo as FiltrosExportar["tipo"],
    periodo: { tipo: "datas", ...trecho },
    medida: comprimento,
    setores: linha.setores as FiltrosExportar["setores"],
    secoes: linha.secoes.filter((s) => (SECOES as readonly string[]).includes(s)) as FiltrosExportar["secoes"],
    formato: linha.formato,
  };
  const arquivo = await gerarArquivo(filtros, trecho);
  if (!arquivo) return new Response(null, { status: 204, headers: SEM_CACHE });
  return new Response(arquivo.bytes as BodyInit, {
    headers: {
      ...SEM_CACHE,
      "Content-Type": arquivo.tipoMime,
      "Content-Disposition": `attachment; filename="${arquivo.nome}"`,
    },
  });
}
