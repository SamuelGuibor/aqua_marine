import type { Metadata } from "next";
import { Suspense } from "react";

import { ConfigurarTablet } from "@/components/configurar/ConfigurarTablet";
import { CascaConfigTablet, EsperaDoVinculo } from "@/components/vistas/VistaConfigTablet";
import { lerTabletDoAparelho, paginaExigeRH } from "@/lib/auth/acesso";

// Configurar tablet (SCRUM-42). Cabeçalho e passos saem no shell estático; a sessão e o vínculo
// deste aparelho (cookie) são lidos atrás de <Suspense>. Sem sessão vai para /entrar.

export const metadata: Metadata = {
  title: "Configurar tablet · AquaPulse",
};

export default function PaginaConfigurarTablet() {
  return (
    <CascaConfigTablet>
      <Suspense fallback={<EsperaDoVinculo />}>
        <MioloDoAparelho />
      </Suspense>
    </CascaConfigTablet>
  );
}

async function MioloDoAparelho() {
  await paginaExigeRH();
  const aparelho = await lerTabletDoAparelho();
  return (
    <ConfigurarTablet
      vinculo={
        aparelho && {
          nome: aparelho.nome,
          codigo: aparelho.codigo,
          setorId: aparelho.setorId,
          setorNome: aparelho.setorNome,
        }
      }
    />
  );
}
