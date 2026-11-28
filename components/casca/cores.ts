import type { CSSProperties } from "react";

import type { SituacaoSetor } from "@/lib/consultas/agora";
import type { SetorId } from "@/lib/dominio/tablets";
import { cores } from "@/lib/tema/tokens";

import type { EstadoPilula } from "@/components/base/PilulaEstado";

/** `--setor` para a tela de um setor: as classes `bg-setor`, `text-setor` e `border-setor` usam esta cor. */
export function estiloDoSetor(setor: SetorId): CSSProperties {
  return { "--setor": cores.setor[setor].DEFAULT } as CSSProperties;
}

/** A pílula da barra para cada situação do setor (SCRUM-39; pausa e parada no SCRUM-60). */
export const PILULA_DA_SITUACAO: Record<SituacaoSetor, EstadoPilula> = {
  rodando: "rodando",
  sem_producao: "sem-producao",
  fechado: "fechado",
  pausado: "pausado",
  parado_sem_motivo: "parada-sem-motivo",
};
