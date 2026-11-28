import type { Metadata } from "next";

import { TelaDoSetor } from "@/components/casca/TelaDoSetor";

// /fabrica/injetora (SCRUM-45): a casca do operador com a barra do setor. O miolo entra no card da tela.
export const metadata: Metadata = {
  title: "Injetora · AquaPulse",
};

export default function PaginaInjetora() {
  return <TelaDoSetor setor="inj" sufixo="Produção de placas" />;
}
