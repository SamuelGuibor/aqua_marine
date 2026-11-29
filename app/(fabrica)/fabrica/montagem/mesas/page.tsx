import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { MesasAoVivo } from "@/components/fabrica/MesasAoVivo";
import { EsqueletoMesas } from "@/components/vistas/VistaMesas";
import { paginaAcessoAoSetor } from "@/lib/auth/acesso";
import { type EstadoDoSetor, estadoDoSetor } from "@/lib/consultas/setor";

// /fabrica/montagem/mesas (SCRUM-53, SCRUM-55): painel de mesas e a gaveta de operadoras. Escreve só com tablet
// vinculado à Montagem; senha de RH/Admin só lê; tablet de outro setor vai para o dele. Shell estático: o
// cabeçalho sem ações. Atrás do <Suspense>: o acesso e o estado do setor, que depois se atualiza a cada 2 s.
export const metadata: Metadata = {
  title: "Mesas · Montagem · AquaPulse",
};

export default function PaginaMesas() {
  return (
    <Suspense fallback={<EsqueletoMesas />}>
      <Mesas />
    </Suspense>
  );
}

async function lerEstado(): Promise<EstadoDoSetor | null> {
  try {
    return await estadoDoSetor("mon");
  } catch (erro) {
    unstable_rethrow(erro);
    console.error("Mesas: falha ao ler o estado", erro);
    return null;
  }
}

async function Mesas() {
  const { modo } = await paginaAcessoAoSetor("mon");
  return <MesasAoVivo inicial={await lerEstado()} somenteLeitura={modo === "leitura"} />;
}
