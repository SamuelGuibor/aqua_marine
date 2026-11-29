import type { Metadata } from "next";

import { TelaProvisoriaRH } from "@/components/rh/CascaRH";

// /rh/agora · tela inicial do RH (SCRUM-67 e SCRUM-68).

export const metadata: Metadata = {
  title: "Agora · RH · AquaPulse",
};

export default function PaginaAgora() {
  return <TelaProvisoriaRH titulo="Agora" />;
}
