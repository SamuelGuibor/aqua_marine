import type { Metadata } from "next";

import { TelaDoSetor } from "@/components/casca/TelaDoSetor";

// /fabrica/teste-embalagem (SCRUM-45): a casca do operador com a barra do setor. O miolo entra no card da tela.
export const metadata: Metadata = {
  title: "Teste & Embalagem · AquaPulse",
};

export default function PaginaTesteEmbalagem() {
  return <TelaDoSetor setor="tes" />;
}
