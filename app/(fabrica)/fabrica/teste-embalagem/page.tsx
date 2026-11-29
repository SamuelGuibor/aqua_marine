import type { Metadata } from "next";

import { TelaDoSetor } from "@/components/casca/TelaDoSetor";
import { MioloOperadorDoSetor } from "@/components/fabrica/MioloOperador";

// /fabrica/teste-embalagem (SCRUM-45, 56, 57 e 59): a casca do operador com a barra do setor e o miolo do
// Teste & Embalagem (pacote atual, resumo do dia, a faixa "Registrar", placas por pacote, estoque e OP).
export const metadata: Metadata = {
  title: "Teste & Embalagem · AquaPulse",
};

export default function PaginaTesteEmbalagem() {
  return (
    <TelaDoSetor setor="tes">
      <MioloOperadorDoSetor setor="tes" />
    </TelaDoSetor>
  );
}
