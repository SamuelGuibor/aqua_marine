import type { ReactNode } from "react";

import { CascaAdmin } from "@/components/admin/CascaAdmin";

// Casca do Admin (SCRUM-41): barra com logo, "Ir para o RH" e as abas. Faz parte do shell estático;
// quem confere o papel é cada página (paginaExigeAdmin, atrás do <Suspense>).

export default function LayoutAdmin({ children }: { children: ReactNode }) {
  return <CascaAdmin>{children}</CascaAdmin>;
}
