import type { Metadata } from "next";

import { TelaDoSetor } from "@/components/casca/TelaDoSetor";
import { MioloOperadorDoSetor } from "@/components/fabrica/MioloOperador";

// /fabrica/injetora (SCRUM-45, 49, 50 e 52): a casca do operador com a barra do setor e o miolo da Injetora
// (lote atual, resumo do dia e o teclado "Registrar"). A casca confere o vínculo ou a sessão antes do miolo.
export const metadata: Metadata = {
  title: "Injetora · AquaPulse",
};

export default function PaginaInjetora() {
  return (
    <TelaDoSetor setor="inj" sufixo="Produção de placas">
      <MioloOperadorDoSetor setor="inj" />
    </TelaDoSetor>
  );
}
