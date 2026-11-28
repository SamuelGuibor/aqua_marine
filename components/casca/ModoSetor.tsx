"use client";

import { createContext, type ReactNode, useContext } from "react";

import type { SetorId } from "@/lib/dominio/tablets";

// Modo da tela de setor (SCRUM-45), para o miolo de cada setor (SCRUM-49, 54, 56): qual setor e se este
// aparelho só lê (sessão de RH/Admin ou TV). Em só leitura os botões de registro ficam desabilitados.

export type ModoSetor = { setor: SetorId; somenteLeitura: boolean };

const Contexto = createContext<ModoSetor | null>(null);

export function ProvedorModoSetor({ valor, children }: { valor: ModoSetor; children: ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** O modo da tela de setor em que o componente está. Fora de uma, lança erro. */
export function useModoSetor(): ModoSetor {
  const modo = useContext(Contexto);
  if (!modo) throw new Error("useModoSetor fora de uma tela de setor (TelaDoSetor).");
  return modo;
}
