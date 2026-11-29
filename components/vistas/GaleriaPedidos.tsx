"use client";

import { useState } from "react";

import type { FiltroMedida } from "@/components/rh/pedidos/contas";
import { CascaRH } from "@/components/rh/CascaRH";

import { VistaPedidos, type VistaPedidosProps } from "./VistaPedidos";

// Galeria da tela RH · Pedidos e estoque (SCRUM-74, 75, 76): a vista dentro da casca do RH, com o filtro e a OP
// aberta num estado local (a página de verdade os liga à URL) e escritas que só respondem "ok".

export type GaleriaPedidosProps = Omit<VistaPedidosProps, "aoMudarFiltro" | "aoAbrirOP" | "aoFecharOP" | "acoes" | "aoSalvar"> & {
  relogioFixo: string;
};

export function GaleriaPedidos({ relogioFixo, filtro: filtroInicial, op: opInicial, ...resto }: GaleriaPedidosProps) {
  const [filtro, setFiltro] = useState<FiltroMedida>(filtroInicial);
  const [op, setOp] = useState<string | null>(opInicial);
  return (
    <CascaRH abaAtiva="pedidos" relogioFixo={relogioFixo}>
      <VistaPedidos {...resto} filtro={filtro} aoMudarFiltro={setFiltro} op={op} aoAbrirOP={setOp} aoFecharOP={() => setOp(null)} />
    </CascaRH>
  );
}
