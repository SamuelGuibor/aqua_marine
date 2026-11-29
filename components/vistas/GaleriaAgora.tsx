"use client";

import { useState } from "react";

import type { FiltroMedida } from "@/components/rh/agora/contas";
import { CascaRH } from "@/components/rh/CascaRH";
import type { SetorId } from "@/lib/dominio/tablets";

import { VistaAgora, type VistaAgoraProps } from "./VistaAgora";

// Galeria da tela RH · Agora (SCRUM-67/68): a vista dentro da casca do RH, com o filtro e o foco num estado local
// (a página de verdade os liga à URL) e a hora parada.

export type GaleriaAgoraProps = Omit<VistaAgoraProps, "aoMudarMedida" | "aoMudarSetor"> & { relogioFixo: string };

export function GaleriaAgora({ relogioFixo, medida: medidaInicial, setor: setorInicial, ...resto }: GaleriaAgoraProps) {
  const [medida, setMedida] = useState<FiltroMedida>(medidaInicial);
  const [setor, setSetor] = useState<SetorId | null>(setorInicial);
  return (
    <CascaRH abaAtiva="agora" relogioFixo={relogioFixo}>
      <VistaAgora {...resto} horaFixa medida={medida} aoMudarMedida={setMedida} setor={setor} aoMudarSetor={setSetor} />
    </CascaRH>
  );
}
