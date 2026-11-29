import type { Metadata } from "next";

import { PaginaHistorico } from "@/components/historico/PaginaHistorico";
import { VistaHistTeste } from "@/components/vistas/VistaHistTeste";

// /fabrica/teste-embalagem/historico (SCRUM-65): testadas, embaladas por medida, defeitos e tempos por dia, somente
// leitura, com a busca de dia em 30 dias e Este mês. Aberta pelo botão `Histórico` da barra do Teste & Embalagem; o
// voltar retorna para ela. `?periodo=&medida=&dia=&busca=`.
export const metadata: Metadata = {
  title: "Histórico · Teste & Embalagem · AquaPulse",
};

export default function PaginaHistoricoTeste({ searchParams }: PageProps<"/fabrica/teste-embalagem/historico">) {
  return <PaginaHistorico setor="tes" Vista={VistaHistTeste} searchParams={searchParams} />;
}
