import { connection } from "next/server";
import { Suspense } from "react";

import { FolhaRelatorio } from "@/components/rh/FolhaRelatorio";
import { lerDadosDoRelatorio } from "@/lib/consultas/exportar";
import { montarRelatorio } from "@/lib/dominio/exportar";
import { conferirTokenDeImpressao, segredoDeImpressao } from "@/lib/exportar/token-impressao";

// /relatorio/<tipo>?t=<token> (SCRUM-83): a folha do relatório para o serviço de PDF imprimir. Sem sessão: a proteção é o
// token curto assinado (5 min) que o app gera no pedido; ele carrega os filtros e o trecho do período. Quem responde 401 é
// o proxy.ts (com `cacheComponents` um erro dentro da página sairia com status 200); aqui o token é conferido de novo e,
// sem ele, nada é lido do banco. Nunca em cache: cada pedido tem o próprio token e os próprios filtros.

export default function PaginaDeImpressao({ params, searchParams }: PageProps<"/relatorio/[tipo]">) {
  return (
    <Suspense fallback={null}>
      <Folha params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Folha({ params, searchParams }: Pick<PageProps<"/relatorio/[tipo]">, "params" | "searchParams">) {
  await connection();
  const [{ tipo }, { t }] = await Promise.all([params, searchParams]);
  const segredo = segredoDeImpressao();
  const carga = segredo ? conferirTokenDeImpressao(typeof t === "string" ? t : null, segredo) : null;
  if (!carga || carga.filtros.tipo !== tipo) return <p>Acesso negado.</p>;

  const dados = await lerDadosDoRelatorio(carga.trecho, { agora: carga.geradoEm });
  const relatorio = montarRelatorio(dados, carga.filtros, carga.trecho);
  const periodo = relatorio.periodo;
  return (
    <FolhaRelatorio
      modo="impressao"
      tipo={carga.filtros.tipo}
      medida={carga.filtros.medida}
      setores={carga.filtros.setores}
      relatorio={relatorio}
      periodo={periodo}
      vazio={relatorio.semDados ? `Sem dados de ${periodo[0].toLowerCase()}` : null}
    />
  );
}
