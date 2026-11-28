import { type ReactNode, Suspense } from "react";

import { paginaExigeFabrica } from "@/lib/auth/acesso";

// Layout da área Fábrica (SCRUM-45): abre com tablet vinculado ou com sessão de RH/Admin. O proxy.ts já
// mandou para /entrar quem não tem nenhum dos dois cookies; aqui o vínculo e a sessão são conferidos no
// banco (tablet revogado ou sessão encerrada também vão para /entrar). A conferência fica atrás de um
// <Suspense> (cacheComponents: cookies não entram no shell) e não desenha nada; cada tela de setor decide
// registrar, só ler ou levar o tablet para o setor dele.

export default function LayoutFabrica({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <ConferirAcesso />
      </Suspense>
      {children}
    </>
  );
}

async function ConferirAcesso(): Promise<null> {
  await paginaExigeFabrica();
  return null;
}
