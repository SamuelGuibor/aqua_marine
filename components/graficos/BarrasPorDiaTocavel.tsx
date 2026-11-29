"use client";

import clsx from "clsx";
import { useState } from "react";

import { type BarrasPorDiaBase, GradeBarrasPorDia, calcularDias, textoVariacao } from "./BarrasPorDia";

// Barras por dia com seleção (SCRUM-28) · Client Component. Cada dia é um botão (aria-pressed) da
// altura do gráfico; tocar de novo no dia selecionado limpa. Controlado (`selecionado` + `aoSelecionar`)
// ou solto (`selecionadoInicial`). Com `leituraPadrao`, mostra em cima a leitura do dia tocado
// ("09/11 · 660 placas · ▲ 59%") num aria-live; sem ela, a tela mostra a leitura onde quiser.

export type BarrasPorDiaTocavelProps = BarrasPorDiaBase & {
  /** Nome do grupo de botões para o leitor de tela, ex.: "Produção por dia". */
  rotulo: string;
  selecionado?: string | null;
  selecionadoInicial?: string | null;
  aoSelecionar?: (id: string | null) => void;
  /** Texto sem dia tocado, ex.: "4 de 5 dias na meta · média 627/dia". Liga a linha de leitura. */
  leituraPadrao?: string;
};

export function BarrasPorDiaTocavel({
  rotulo,
  porte,
  className,
  selecionado,
  selecionadoInicial = null,
  aoSelecionar,
  leituraPadrao,
  ...base
}: BarrasPorDiaTocavelProps) {
  const [interno, setInterno] = useState<string | null>(selecionadoInicial);
  const atual = selecionado !== undefined ? selecionado : interno;
  const { teto, dias, linhas } = calcularDias(base);
  const escolhido = dias.find((d) => d.id === atual);

  function tocar(id: string) {
    const novo = atual === id ? null : id;
    if (selecionado === undefined) setInterno(novo);
    aoSelecionar?.(novo);
  }

  return (
    <div className={clsx("flex w-full min-w-0 flex-col gap-3", className)}>
      {leituraPadrao !== undefined && (
        <p aria-live="polite" className="text-15 font-semibold text-texto">
          {escolhido
            ? `${escolhido.dia} · ${escolhido.texto ?? escolhido.valor}${base.unidade ? ` ${base.unidade}` : ""}${
                escolhido.variacao !== undefined ? ` · ${textoVariacao(escolhido.variacao)}` : ""
              }`
            : leituraPadrao}
        </p>
      )}
      <div role="group" aria-label={rotulo} className="min-w-0">
        <GradeBarrasPorDia
          dias={dias}
          linhas={linhas}
          teto={teto}
          porte={porte}
          coluna={(d, conteudo, classes) => (
            <button
              key={d.id}
              type="button"
              aria-pressed={atual === d.id}
              aria-label={d.rotuloFinal}
              onClick={() => tocar(d.id)}
              className={clsx(classes, "w-full p-0 hover:bg-cartao-selecionado aria-pressed:bg-cartao-selecionado")}
            >
              {conteudo}
            </button>
          )}
        />
      </div>
    </div>
  );
}
