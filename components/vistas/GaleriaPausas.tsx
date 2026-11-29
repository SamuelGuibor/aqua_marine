"use client";

import { useState } from "react";

import type { FiltrosPausas } from "@/components/rh/pausas/contas";
import { CascaRH } from "@/components/rh/CascaRH";
import { PainelClassificar, type PainelClassificarProps } from "@/components/rh/pausas/PainelClassificar";
import { PainelMotivos, type PainelMotivosProps } from "@/components/rh/pausas/PainelMotivos";

import { VistaPausas, type VistaPausasProps } from "./VistaPausas";

// Galeria da tela RH · Pausas (SCRUM-77/78/79): a vista dentro da casca do RH, com os filtros e os painéis num
// estado local (a página de verdade os liga à URL) e a hora parada.

export type GaleriaPausasProps = Omit<VistaPausasProps, "aoMudarFiltros" | "aoClassificar" | "aoAbrirMotivos" | "children"> & {
  relogioFixo: string;
  /** Painel Classificar aberto nesta parada. */
  classificar?: string | null;
  escolhaInicial?: PainelClassificarProps["escolhaInicial"];
  /** Painel Motivos e regras aberto, com o setor e o rascunho do estado. */
  motivos?: Pick<PainelMotivosProps, "setorInicial" | "rascunhoInicial" | "campoInicial">;
};

export function GaleriaPausas({ relogioFixo, filtros: inicial, classificar: classificarInicial = null, escolhaInicial, motivos: motivosIniciais, ...resto }: GaleriaPausasProps) {
  const [filtros, setFiltros] = useState<FiltrosPausas>(inicial);
  const [classificar, setClassificar] = useState<string | null>(classificarInicial);
  // A escolha do estado vale só na primeira abertura: fechar descarta (reabrir vem do "banco").
  const [escolha, setEscolha] = useState(escolhaInicial);
  const [motivos, setMotivos] = useState(motivosIniciais);
  const [motivosAberto, setMotivosAberto] = useState(Boolean(motivosIniciais));
  const [aviso, setAviso] = useState<string | null>(null);
  return (
    <CascaRH abaAtiva="pausas" relogioFixo={relogioFixo}>
      <VistaPausas
        {...resto}
        horaFixa
        filtros={filtros}
        aoMudarFiltros={(f) => setFiltros((a) => ({ ...a, ...f }))}
        aoClassificar={setClassificar}
        aoAbrirMotivos={() => setMotivosAberto(true)}
        aviso={aviso ?? resto.aviso}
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
        {resto.dados && (
          <PainelMotivos
            dados={resto.dados}
            aberto={motivosAberto}
            aoFechar={() => {
              setMotivosAberto(false);
              setMotivos(undefined);
            }}
            aoSalvo={setAviso}
            {...motivos}
          />
        )}
      </VistaPausas>
    </CascaRH>
  );
}
