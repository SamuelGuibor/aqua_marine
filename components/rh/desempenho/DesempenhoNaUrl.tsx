"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo } from "react";

import { VistaDesempenho } from "@/components/vistas/VistaDesempenho";
import { gravarParametros, useSobreposicaoNaUrl } from "@/hooks/useParametroUrl";
import type { Desempenho, PeriodoDesempenho } from "@/lib/dominio/desempenho";
import { comParametros } from "@/lib/url/parametros";

import { type FiltrosDesempenho, lerFiltros, paraParametros } from "./filtros";

// Liga a vista do RH · Desempenho à URL (SCRUM-70). Medida, setor, operadora, origem, dia e aba trocam no lugar
// (`gravarParametros`, sem ir ao servidor: o resultado já vem quebrado); o período muda a consulta e navega
// (`router.replace`, sem entrada no histórico). Revalida ao voltar para a aba. Usa useSearchParams: fica atrás de
// um <Suspense> (cacheComponents).

export type DesempenhoNaUrlProps = {
  hoje: string;
  periodo: PeriodoDesempenho;
  dados: Desempenho | null;
  falhou: boolean;
};

export function DesempenhoNaUrl({ hoje, periodo, dados, falhou }: DesempenhoNaUrlProps) {
  const router = useRouter();
  const busca = useSearchParams();
  const filtros = useMemo(() => ({ ...lerFiltros(busca), periodo }), [busca, periodo]);
  // `?registro=inj-0911`: abrir entra no histórico (o voltar fecha), trocar de célula não empilha.
  const registro = useSobreposicaoNaUrl("registro");

  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, [router]);

  const aoMudar = useCallback(
    (m: Partial<FiltrosDesempenho>) => {
      if (m.periodo !== undefined && m.periodo !== periodo) {
        // Outro período: outra consulta. O dia tocado e o registro aberto não valem mais.
        const nova = comParametros(window.location.search, { ...paraParametros(m), dia: null, registro: null });
        router.replace(`${window.location.pathname}${nova}`, { scroll: false });
        return;
      }
      const { periodo: _ignorado, ...resto } = m;
      void _ignorado;
      gravarParametros(paraParametros(resto));
    },
    [periodo, router],
  );

  return (
    <VistaDesempenho
      hoje={hoje}
      periodo={periodo}
      estado={falhou ? "erro" : "pronto"}
      dados={dados}
      filtros={filtros}
      aoMudar={aoMudar}
      aoTentarDeNovo={() => router.refresh()}
      registro={registro.valor}
      aoAbrirRegistro={(chave) => registro.abrir(chave)}
    />
  );
}
