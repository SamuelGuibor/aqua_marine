import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { PausasAoVivo } from "@/components/rh/pausas/PausasAoVivo";
import { VistaPausas } from "@/components/vistas/VistaPausas";
import { paginaExigeRH } from "@/lib/auth/acesso";
import { type DadosPausasRH, pausasDoRH } from "@/lib/consultas/pausas-rh";

// /rh/pausas · RH · Pausas (SCRUM-77, 78, 79). Shell estático: a barra (layout), o título e os esqueletos.
// Atrás do <Suspense>: a sessão (de novo, antes de ler) e a leitura do mês, de ontem e de hoje (dias fechados em
// cache por `pausas:<dia>`; hoje ao vivo). Filtros e painéis (`?periodo=&setor=&motivo=&classificar=&motivos=1`)
// são lidos no aparelho. As Server Actions dos painéis (`lib/acoes/pausas.ts`) invalidam as tags e a página volta
// a ser desenhada na mesma resposta.

export const metadata: Metadata = {
  title: "Pausas · RH · AquaPulse",
};

const FILTROS_PADRAO = { periodo: "hoje", setor: null, motivo: null } as const;

export default function PaginaPausas() {
  return (
    <Suspense fallback={<VistaPausas dados={null} filtros={FILTROS_PADRAO} />}>
      <Pausas />
    </Suspense>
  );
}

async function lerPausas(): Promise<DadosPausasRH | null> {
  try {
    return await pausasDoRH();
  } catch (erro) {
    unstable_rethrow(erro);
    console.error("RH · Pausas: falha ao ler as pausas", erro);
    return null;
  }
}

async function Pausas() {
  await paginaExigeRH();
  return <PausasAoVivo inicial={await lerPausas()} />;
}
