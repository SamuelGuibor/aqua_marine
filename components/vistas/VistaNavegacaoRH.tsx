"use client";

import { useMemo } from "react";

import { CascaRH, TelaProvisoriaRH } from "@/components/rh/CascaRH";
import { ItensDoMenuRH } from "@/components/rh/MenuRH";
import type { AbaRH } from "@/components/rh/NavegacaoRH";

// Galeria da barra do RH (SCRUM-66): a casca com a aba ativa, o relógio parado e o miolo provisório.
// `itensExtras` prova os itens a mais do menu "⋯" que cada tela pode pôr.

export type VistaNavegacaoRHProps = {
  abaAtiva: AbaRH;
  titulo: string;
  relogioFixo: string;
  itensExtras?: readonly string[];
};

export function VistaNavegacaoRH({ abaAtiva, titulo, relogioFixo, itensExtras }: VistaNavegacaoRHProps) {
  const itens = useMemo(() => (itensExtras ?? []).map((rotulo) => ({ rotulo, aoTocar: () => {} })), [itensExtras]);
  return (
    <CascaRH abaAtiva={abaAtiva} relogioFixo={relogioFixo}>
      {itens.length > 0 && <ItensDoMenuRH itens={itens} />}
      <TelaProvisoriaRH titulo={titulo} />
    </CascaRH>
  );
}
