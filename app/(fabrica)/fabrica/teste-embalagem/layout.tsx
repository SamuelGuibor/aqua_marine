import type { ReactNode } from "react";

import { estiloDoSetor } from "@/components/casca/cores";

// --setor da tela de Teste & Embalagem e das que vêm abaixo dela (histórico): a cor do setor para o miolo (SCRUM-45).
export default function LayoutTesteEmbalagem({ children }: { children: ReactNode }) {
  return (
    <div className="contents" style={estiloDoSetor("tes")}>
      {children}
    </div>
  );
}
