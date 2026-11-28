import type { Metadata } from "next";

import { TelaDoSetor } from "@/components/casca/TelaDoSetor";

// /fabrica/montagem (SCRUM-45): a casca do operador com a barra do setor. O miolo entra no card da tela.
export const metadata: Metadata = {
  title: "Montagem · AquaPulse",
};

export default function PaginaMontagem() {
  return <TelaDoSetor setor="mon" />;
}
