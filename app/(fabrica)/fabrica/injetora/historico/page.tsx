import type { Metadata } from "next";

import { PaginaHistorico } from "@/components/historico/PaginaHistorico";
import { VistaHistInjetora } from "@/components/vistas/VistaHistInjetora";

// /fabrica/injetora/historico (SCRUM-63): resumo do período e os dias em sanfona, somente leitura. Aberta pelo botão
// `Histórico` da barra da Injetora; o voltar retorna para ela. `?periodo=&medida=&dia=`.
export const metadata: Metadata = {
  title: "Histórico · Injetora · AquaPulse",
};

export default function PaginaHistoricoInjetora({ searchParams }: PageProps<"/fabrica/injetora/historico">) {
  return <PaginaHistorico setor="inj" Vista={VistaHistInjetora} searchParams={searchParams} />;
}
