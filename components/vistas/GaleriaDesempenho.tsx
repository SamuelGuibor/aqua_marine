"use client";

import { useState } from "react";

import { FILTROS_PADRAO, type FiltrosDesempenho } from "@/components/rh/desempenho/filtros";
import { CascaRH } from "@/components/rh/CascaRH";
import type { Desempenho, PeriodoComGrade } from "@/lib/dominio/desempenho";

import { VistaDesempenho, type VistaDesempenhoProps } from "./VistaDesempenho";

// Galeria do RH · Desempenho (SCRUM-70 a 73): a vista dentro da casca do RH, com os filtros num estado local (a
// página de verdade os liga à URL) e o resultado de cada período já montado com os dias de exemplo.

export type GaleriaDesempenhoProps = Omit<VistaDesempenhoProps, "dados" | "filtros" | "aoMudar" | "periodo" | "aoAbrirRegistro" | "aoFecharRegistro"> & {
  porPeriodo: Partial<Record<PeriodoComGrade, Desempenho | null>>;
  filtros?: Partial<FiltrosDesempenho>;
  relogioFixo: string;
};

export function GaleriaDesempenho({ porPeriodo, filtros: iniciais, relogioFixo, registro: registroInicial = null, ...resto }: GaleriaDesempenhoProps) {
  const [filtros, setFiltros] = useState<FiltrosDesempenho>({ ...FILTROS_PADRAO, ...iniciais });
  const [registro, setRegistro] = useState<string | null>(registroInicial);
  const dados = filtros.periodo === "7d" || filtros.periodo === "mes" ? (porPeriodo[filtros.periodo] ?? null) : null;
  return (
    <CascaRH abaAtiva="desempenho" relogioFixo={relogioFixo}>
      <VistaDesempenho
        {...resto}
        periodo={filtros.periodo}
        dados={dados}
        filtros={filtros}
        registro={registro}
        aoAbrirRegistro={setRegistro}
        aoFecharRegistro={() => setRegistro(null)}
        // Na galeria, salvar só fecha o formulário (não há banco).
        aoSalvarCorrecao={resto.aoSalvarCorrecao ?? (async () => ({ ok: true }))}
        aoMarcarRevisado={resto.aoMarcarRevisado ?? (async () => ({ ok: true }))}
        aoMudar={(m) => setFiltros((f) => ({ ...f, ...m, ...(m.periodo && m.periodo !== f.periodo ? { dia: null } : {}) }))}
      />
    </CascaRH>
  );
}
