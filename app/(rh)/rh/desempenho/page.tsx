import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { DesempenhoNaUrl } from "@/components/rh/desempenho/DesempenhoNaUrl";
import { EsqueletoDesempenho } from "@/components/vistas/VistaDesempenho";
import { paginaExigeRH } from "@/lib/auth/acesso";
import { desempenho } from "@/lib/consultas/desempenho";
import { type Desempenho, lerPeriodoDesempenho, temGrade } from "@/lib/dominio/desempenho";
import { diaDe } from "@/lib/dominio/tempo";

// /rh/desempenho (SCRUM-70 a 73): "Estamos batendo a meta do período? O que está piorando?", com dados até ontem.
// Shell estático: a barra do RH (layout) e o esqueleto da tela. Atrás do <Suspense>: a sessão (de novo, antes de ler),
// o período (`searchParams` é Promise) e o resultado de SCRUM-69, em cache por mês e setor. Os outros filtros
// (`?medida=&setor=&operadora=&origem=&dia=&aba=`) e o registro aberto (`?registro=inj-0911`) são lidos no aparelho.

export const metadata: Metadata = {
  title: "Desempenho · RH · AquaPulse",
};

export default function PaginaDesempenho({ searchParams }: PageProps<"/rh/desempenho">) {
  return (
    <Suspense fallback={<EsqueletoDesempenho />}>
      <DesempenhoDoPeriodo searchParams={searchParams} />
    </Suspense>
  );
}

async function DesempenhoDoPeriodo({ searchParams }: Pick<PageProps<"/rh/desempenho">, "searchParams">) {
  await paginaExigeRH();
  const periodo = lerPeriodoDesempenho((await searchParams).periodo);
  const agora = new Date();
  let dados: Desempenho | null = null;
  let falhou = false;
  if (temGrade(periodo)) {
    try {
      dados = await desempenho(periodo, { agora });
    } catch (erro) {
      unstable_rethrow(erro);
      console.error("RH · Desempenho: falha ao ler o período", erro);
      falhou = true;
    }
  }
  return (
    <Suspense fallback={<EsqueletoDesempenho />}>
      <DesempenhoNaUrl hoje={diaDe(agora)} periodo={periodo} dados={dados} falhou={falhou} />
    </Suspense>
  );
}
