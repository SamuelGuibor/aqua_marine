"use client";

import { useState } from "react";

import type { FiltrosPausas } from "@/components/rh/pausas/contas";
import { CascaRH } from "@/components/rh/CascaRH";
import { PainelClassificar, type PainelClassificarProps } from "@/components/rh/pausas/PainelClassificar";

import { VistaPausas, type VistaPausasProps } from "./VistaPausas";

// Galeria da tela RH · Pausas (SCRUM-77/78/79): a vista dentro da casca do RH, com os filtros e os painéis num
// estado local (a página de verdade os liga à URL) e a hora parada.

export type GaleriaPausasProps = Omit<VistaPausasProps, "aoMudarFiltros" | "aoClassificar" | "aoAbrirMotivos" | "children"> & {
  relogioFixo: string;
  /** Painel Classificar aberto nesta parada. */
  classificar?: string | null;
  escolhaInicial?: PainelClassificarProps["escolhaInicial"];
};

export function GaleriaPausas({ relogioFixo, filtros: inicial, classificar: classificarInicial = null, escolhaInicial, ...resto }: GaleriaPausasProps) {
  const [filtros, setFiltros] = useState<FiltrosPausas>(inicial);
  const [classificar, setClassificar] = useState<string | null>(classificarInicial);
  // A escolha do estado vale só na primeira abertura: fechar descarta (reabrir vem do "banco").
  const [escolha, setEscolha] = useState(escolhaInicial);
  return (
    <CascaRH abaAtiva="pausas" relogioFixo={relogioFixo}>
      <VistaPausas
        {...resto}
        horaFixa
        filtros={filtros}
        aoMudarFiltros={(f) => setFiltros((a) => ({ ...a, ...f }))}
        aoClassificar={setClassificar}
      >
        {resto.dados && (
          <PainelClassificar
            dados={resto.dados}
            pausaId={classificar}
            aoFechar={() => {
              setClassificar(null);
              setEscolha(undefined);
            }}
            escolhaInicial={escolha}
          />
        )}
      </VistaPausas>
    </CascaRH>
  );
}
