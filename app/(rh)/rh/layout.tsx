import { type ReactNode, Suspense } from "react";

import { CascaRH } from "@/components/rh/CascaRH";
import { paginaExigeRH } from "@/lib/auth/acesso";

// Layout das telas do RH (SCRUM-66): a casca (barra + miolo) faz parte do shell estático. A sessão de RH ou
// Admin é conferida no banco atrás de um <Suspense> (cacheComponents: a sessão não entra no shell) e não
// desenha nada; o proxy.ts já mandou para /entrar quem nem tem o cookie. Cada página que lê dados confere de
// novo antes de ler (`paginaExigeRH`, uma leitura por requisição).

export default function LayoutRH({ children }: { children: ReactNode }) {
  return (
    <CascaRH>
      <Suspense fallback={null}>
        <ConferirAcesso />
      </Suspense>
      {children}
    </CascaRH>
  );
}

async function ConferirAcesso(): Promise<null> {
  await paginaExigeRH();
  return null;
}
