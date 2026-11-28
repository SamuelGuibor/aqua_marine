import type { Metadata } from "next";

import { VistaEntrar } from "@/components/vistas/VistaEntrar";
import { entrar } from "@/lib/acoes/acesso";

// /entrar (SCRUM-35): shell estático. Quem já tem sessão é mandado para /area pelo proxy.ts;
// a senha é conferida pela Server Action `entrar`, que redireciona para /area quando está certa.

export const metadata: Metadata = {
  title: "Entrar · AquaPulse",
};

export default function PaginaEntrar() {
  return <VistaEntrar acao={entrar} />;
}
