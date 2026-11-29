// Valores de exemplo da barra do RH (SCRUM-66), dos quadros RH2-*: relógio 09:49.
import type { VistaNavegacaoRHProps } from "@/components/vistas/VistaNavegacaoRH";
import type { EstadoDe } from "@/lib/telas/registro";

const RELOGIO = "09:49";

export const rhNavegacao: Record<EstadoDe<"rh-navegacao">, VistaNavegacaoRHProps> = {
  agora: { abaAtiva: "agora", titulo: "Agora", relogioFixo: RELOGIO },
  desempenho: { abaAtiva: "desempenho", titulo: "Desempenho", relogioFixo: RELOGIO },
  pedidos: { abaAtiva: "pedidos", titulo: "Pedidos e estoque", relogioFixo: RELOGIO },
  pausas: { abaAtiva: "pausas", titulo: "Pausas", relogioFixo: RELOGIO, itensExtras: ["Motivos e regras"] },
};
