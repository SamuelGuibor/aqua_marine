"use client";

import type { ReactNode } from "react";

import { useModoSetor } from "@/components/casca/ModoSetor";
import type { NovoItem } from "@/hooks/useSetorAoVivo";
import { useSetorAoVivo } from "@/hooks/useSetorAoVivo";
import type { EstadoDoSetor } from "@/lib/consultas/setor";

import { AvisoParadaDoSetor } from "./AvisoParada";
import { BarraDoSetor, type BarraDoSetorProps } from "./BarraDoSetor";
import { FaixaPausadoDoSetor } from "./FaixaPausado";
import { ProvedorPausa } from "./ProvedorPausa";

// A parte de cima da tela de setor com a pausa (SCRUM-60 e 61): barra, faixa amarela, o miolo (filho) e o aviso.
// Não desenha caixa própria: os filhos ficam direto dentro da casca (`casca-cabe`), como antes.
// - `SetorComPausa`: com estado e `enviar` de fora (galeria, estado local).
// - `SetorComPausaAoVivo`: a página real; lê /api/tablet/estado (15 s; 5 s em só leitura) e manda pelo sync.

export type SetorComPausaProps = {
  estado: EstadoDoSetor | null;
  enviar: (novo: NovoItem) => unknown;
  barra: BarraDoSetorProps;
  agoraFixo?: string;
  manualInicial?: boolean;
  children: ReactNode;
};

export function SetorComPausa({ estado, enviar, barra, agoraFixo, manualInicial, children }: SetorComPausaProps) {
  return (
    <ProvedorPausa estado={estado} enviar={enviar} agoraFixo={agoraFixo} manualInicial={manualInicial}>
      <BarraDoSetor {...barra} />
      <FaixaPausadoDoSetor />
      {children}
      <AvisoParadaDoSetor />
    </ProvedorPausa>
  );
}

export function SetorComPausaAoVivo({
  inicial,
  barra,
  children,
}: {
  inicial: EstadoDoSetor | null;
  barra: BarraDoSetorProps;
  children: ReactNode;
}) {
  const { setor, somenteLeitura } = useModoSetor();
  const vivo = useSetorAoVivo(setor, somenteLeitura ? 5_000 : 15_000, { inicial, somenteLeitura });
  return (
    <SetorComPausa estado={vivo.estado} enviar={vivo.enviar} barra={barra}>
      {children}
    </SetorComPausa>
  );
}
