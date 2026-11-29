import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";

import { TelaDoSetor } from "@/components/casca/TelaDoSetor";
import { MontagemAoVivo } from "@/components/fabrica/MontagemAoVivo";
import { type EstadoDoSetor, estadoDoSetor } from "@/lib/consultas/setor";

// /fabrica/montagem (SCRUM-45, SCRUM-54): a casca do operador com a barra do setor e o miolo das raias.
// A casca confere o vínculo e a sessão (tablet da Montagem registra; senha de RH/Admin só lê) atrás do <Suspense>;
// o miolo lê o estado do setor para a primeira pintura e depois se atualiza sozinho a cada 2 s.
export const metadata: Metadata = {
  title: "Montagem · AquaPulse",
};

export default function PaginaMontagem() {
  return (
    <TelaDoSetor setor="mon">
      <MioloDaMontagem />
    </TelaDoSetor>
  );
}

async function lerEstado(): Promise<EstadoDoSetor | null> {
  try {
    return await estadoDoSetor("mon");
  } catch (erro) {
    unstable_rethrow(erro);
    // Sem leitura agora: o miolo mostra "Carregando" e o polling tenta de novo.
    console.error("Montagem: falha ao ler o estado", erro);
    return null;
  }
}

async function MioloDaMontagem() {
  return <MontagemAoVivo inicial={await lerEstado()} />;
}
