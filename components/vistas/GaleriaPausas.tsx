"use client";

import { useState } from "react";

import type { FiltrosPausas } from "@/components/rh/pausas/contas";
import { CascaRH } from "@/components/rh/CascaRH";

import { VistaPausas, type VistaPausasProps } from "./VistaPausas";

// Galeria da tela RH · Pausas (SCRUM-77/78/79): a vista dentro da casca do RH, com os filtros e os painéis num
// estado local (a página de verdade os liga à URL) e a hora parada.

export type GaleriaPausasProps = Omit<VistaPausasProps, "aoMudarFiltros" | "aoClassificar" | "aoAbrirMotivos" | "children"> & {
  relogioFixo: string;
};

export function GaleriaPausas({ relogioFixo, filtros: inicial, ...resto }: GaleriaPausasProps) {
  const [filtros, setFiltros] = useState<FiltrosPausas>(inicial);
  return (
    <CascaRH abaAtiva="pausas" relogioFixo={relogioFixo}>
      <VistaPausas {...resto} horaFixa filtros={filtros} aoMudarFiltros={(f) => setFiltros((a) => ({ ...a, ...f }))} />
    </CascaRH>
  );
}
