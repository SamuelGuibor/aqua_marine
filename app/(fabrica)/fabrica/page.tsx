import type { Metadata } from "next";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { SetoresAoVivo } from "@/components/fabrica/SetoresAoVivo";
import { VistaSetores } from "@/components/vistas/VistaSetores";
import { lerTabletDoAparelho } from "@/lib/auth/acesso";
import { type ResumoAgora, resumoAgora } from "@/lib/consultas/agora";
import { ROTA_SETOR } from "@/lib/dominio/tablets";

// /fabrica · "Escolha o setor" (SCRUM-46 e SCRUM-48). O layout da Fábrica já conferiu tablet ou sessão.
// Tablet vinculado a um setor vai direto para a tela dele; quem entrou com senha vê os três cartões, só leitura.
// Shell estático: o esqueleto dos três cartões. Atrás do <Suspense>: o vínculo e o resumo de agora, que
// depois se atualiza sozinho a cada 5 s (/api/agora).

export const metadata: Metadata = {
  title: "Escolha o setor · AquaPulse",
};

export default function PaginaSetores() {
  return (
    <Suspense fallback={<VistaSetores estado="carregando" setores={[]} />}>
      <Setores />
    </Suspense>
  );
}

async function lerResumo(): Promise<ResumoAgora | null> {
  try {
    return await resumoAgora();
  } catch (erro) {
    unstable_rethrow(erro);
    console.error("Setores: falha ao ler o resumo", erro);
    return null;
  }
}

async function Setores() {
  const tablet = await lerTabletDoAparelho();
  if (tablet?.setorId && tablet.modo === "setor") redirect(ROTA_SETOR[tablet.setorId]);
  return <SetoresAoVivo inicial={await lerResumo()} />;
}
