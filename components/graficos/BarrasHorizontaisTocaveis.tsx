"use client";

import clsx from "clsx";
import { useState } from "react";

import { maiorValor } from "@/lib/graficos/escala";

import {
  type ArranjoBarras,
  type LinhaBarra,
  ConteudoLinhaBarra,
  classesDaLinha,
  rotuloDaLinha,
} from "./BarrasHorizontais";

// Ranking tocável (SCRUM-28) · Client Component. Cada linha é um botão (aria-pressed) com alvo de toque
// 48/44/40 (h-toque). Tocar de novo na linha selecionada limpa a seleção.
// Controlado (`selecionada` + `aoTocar`) ou solto (`selecionadaInicial`, estado próprio).

export type BarrasHorizontaisTocaveisProps = {
  linhas: LinhaBarra[];
  /** Nome do grupo para o leitor de tela, ex.: "Tempo parado por motivo". */
  rotulo: string;
  arranjo?: ArranjoBarras;
  maximo?: number;
  /** Seleção controlada (id ou null). */
  selecionada?: string | null;
  /** Seleção inicial quando não é controlada. */
  selecionadaInicial?: string | null;
  /** Avisado com o novo id (ou null quando desmarca). */
  aoTocar?: (id: string | null) => void;
  /** Complemento do aria-label de cada linha, ex.: "Tocar filtra o registro." */
  dicaToque?: string;
  className?: string;
};

export function BarrasHorizontaisTocaveis({
  linhas,
  rotulo,
  arranjo = "pausas",
  maximo,
  selecionada,
  selecionadaInicial = null,
  aoTocar,
  dicaToque,
  className,
}: BarrasHorizontaisTocaveisProps) {
  const [interna, setInterna] = useState<string | null>(selecionadaInicial);
  const atual = selecionada !== undefined ? selecionada : interna;
  const teto = maximo ?? maiorValor(linhas.map((l) => l.valor));

  function tocar(id: string) {
    const novo = atual === id ? null : id;
    if (selecionada === undefined) setInterna(novo);
    aoTocar?.(novo);
  }

  return (
    <div role="group" aria-label={rotulo} className={clsx("flex w-full min-w-0 flex-col gap-1", className)}>
      {linhas.map((l) => {
        const ligada = atual === l.id;
        return (
          <button
            key={l.id}
            type="button"
            aria-pressed={ligada}
            aria-label={`${rotuloDaLinha(l)}.${dicaToque ? ` ${dicaToque}` : ""}`}
            onClick={() => tocar(l.id)}
            className={clsx(
              classesDaLinha(arranjo),
              "h-toque w-full rounded-10 text-left transition-opacity duration-150",
              arranjo !== "pausas" && "px-2",
              "hover:bg-cartao-selecionado aria-pressed:bg-cartao-selecionado aria-pressed:shadow-[inset_0_0_0_2px_theme(colors.acao.selecao)]",
              atual !== null && !ligada && "opacity-35",
            )}
          >
            <ConteudoLinhaBarra linha={l} arranjo={arranjo} maximo={teto} />
          </button>
        );
      })}
    </div>
  );
}
