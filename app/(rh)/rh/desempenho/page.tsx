import type { Metadata } from "next";

import { TelaProvisoriaRH } from "@/components/rh/CascaRH";

// /rh/desempenho · PROVISÓRIA (SCRUM-66): só o título, até SCRUM-70 entregar a tela.
// O layout do RH já confere a sessão.

export const metadata: Metadata = {
  title: "Desempenho · RH · AquaPulse",
};

export default function PaginaDesempenho() {
  return <TelaProvisoriaRH titulo="Desempenho" />;
}
