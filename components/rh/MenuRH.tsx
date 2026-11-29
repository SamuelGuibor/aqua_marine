"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import type { ItemMenu } from "@/components/sobreposicao/MenuMais";

// Itens a mais do menu "⋯" do RH (SCRUM-66): a barra é do layout, mas cada tela pode pôr itens no menu do
// celular ("Motivos e regras" em Pausas, "Definir mínimos" em Pedidos). A tela renderiza
// <ItensDoMenuRH itens={…} /> (Client Component) e os itens entram depois de Metas e Exportar enquanto ela
// estiver montada. Passe `itens` estável (useMemo ou constante de módulo): cada troca registra de novo.

type Registro = { registrar: (id: number, itens: readonly ItemMenu[]) => void; remover: (id: number) => void };

const ContextoMenuRH = createContext<{ itens: readonly ItemMenu[]; registro: Registro } | null>(null);

export function ProvedorMenuRH({ children }: { children: ReactNode }) {
  const [porTela, setPorTela] = useState<ReadonlyMap<number, readonly ItemMenu[]>>(new Map());
  const registrar = useCallback(
    (id: number, itens: readonly ItemMenu[]) => setPorTela((m) => new Map(m).set(id, itens)),
    [],
  );
  const remover = useCallback(
    (id: number) =>
      setPorTela((m) => {
        const novo = new Map(m);
        novo.delete(id);
        return novo;
      }),
    [],
  );
  // `registro` estável: se mudasse junto com os itens, quem registra registraria de novo a cada troca (laço).
  const registro = useMemo(() => ({ registrar, remover }), [registrar, remover]);
  const valor = useMemo(() => ({ itens: [...porTela.values()].flat(), registro }), [porTela, registro]);
  return <ContextoMenuRH value={valor}>{children}</ContextoMenuRH>;
}

/** Os itens que as telas montadas puseram no menu "⋯". */
export function useItensDoMenuRH(): readonly ItemMenu[] {
  return useContext(ContextoMenuRH)?.itens ?? [];
}

let proximoId = 0;

/** Põe `itens` no menu "⋯" do RH enquanto esta tela estiver montada. Não desenha nada. */
export function ItensDoMenuRH({ itens }: { itens: readonly ItemMenu[] }) {
  const registro = useContext(ContextoMenuRH)?.registro;
  const id = useRef<number | null>(null);
  useEffect(() => {
    if (!registro) return;
    id.current ??= ++proximoId;
    const meu = id.current;
    registro.registrar(meu, itens);
    return () => registro.remover(meu);
  }, [registro, itens]);
  return null;
}
