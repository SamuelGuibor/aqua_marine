import type { Metadata } from "next";

import { PaginaHistorico } from "@/components/historico/PaginaHistorico";
import { VistaHistMontagem } from "@/components/vistas/VistaHistMontagem";

// /fabrica/montagem/historico (SCRUM-64): dias da Montagem por operadora, mesa e medida, somente leitura. Aberta pelo
// botão `Histórico` da barra da Montagem; o voltar retorna para ela. `?periodo=&medida=&dia=`.
export const metadata: Metadata = {
  title: "Histórico · Montagem · AquaPulse",
};

export default function PaginaHistoricoMontagem({ searchParams }: PageProps<"/fabrica/montagem/historico">) {
  return <PaginaHistorico setor="mon" Vista={VistaHistMontagem} searchParams={searchParams} />;
}
