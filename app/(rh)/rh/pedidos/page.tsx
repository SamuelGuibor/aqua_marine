import type { Metadata } from "next";

import { TelaProvisoriaRH } from "@/components/rh/CascaRH";

// /rh/pedidos · PROVISÓRIA (SCRUM-66): só o título, até SCRUM-74 entregar a tela.
// O layout do RH já confere a sessão.

export const metadata: Metadata = {
  title: "Pedidos e estoque · RH · AquaPulse",
};

export default function PaginaPedidos() {
  return <TelaProvisoriaRH titulo="Pedidos e estoque" />;
}
