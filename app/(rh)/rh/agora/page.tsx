import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { AgoraAoVivo } from "@/components/rh/agora/AgoraAoVivo";
import { VistaAgora } from "@/components/vistas/VistaAgora";
import { paginaExigeRH } from "@/lib/auth/acesso";
import { type AgoraRH, agoraDoRH } from "@/lib/consultas/agora-rh";

// /rh/agora · tela inicial do RH (SCRUM-67 e SCRUM-68). Shell estático: a barra (layout), o título e os esqueletos.
// Atrás do <Suspense>: a sessão (de novo, antes de ler) e o dia lido no servidor, que depois se atualiza sozinho
// a cada 5 s (/api/agora?detalhe=rh). Filtro (`?medida=`) e foco (`?setor=`) são lidos no aparelho.

export const metadata: Metadata = {
  title: "Agora · RH · AquaPulse",
};

export default function PaginaAgora() {
  return (
    <Suspense fallback={<VistaAgora dados={null} falhou={false} lidoEm={null} medida={null} setor={null} />}>
      <Agora />
    </Suspense>
  );
}

async function lerAgora(): Promise<AgoraRH | null> {
  try {
    return await agoraDoRH();
  } catch (erro) {
    unstable_rethrow(erro);
    console.error("RH · Agora: falha ao ler o dia", erro);
    return null;
  }
}

async function Agora() {
  await paginaExigeRH();
  return <AgoraAoVivo inicial={await lerAgora()} />;
}
