"use client";

import clsx from "clsx";
import { useState } from "react";

import { formatarNumero } from "@/lib/formatar";

import { EFEITO_TOQUE } from "./estilos";

// −1 / +1. No mínimo o "−" fica apagado (.4) e de fato desabilitado; no máximo, o "+".
// Controlado (`valor` + `aoMudar`) ou solto (`valorInicial`). Com `nome`, vai num <form>.

const PORTES = {
  // Mesa: botão 60×56, valor 46.
  mesa: { botao: "h-[56px] w-[60px] text-22", valor: "min-w-[64px] text-46" },
  // Pacote: botão 64×52, valor 40.
  pacote: { botao: "h-[52px] w-[64px] text-22", valor: "min-w-[56px] text-40" },
  // Painel do RH: 48×48 no celular, 44×44 do tablet para cima; valor 26.
  painel: {
    botao: "h-12 w-12 tablet:h-11 tablet:w-11 text-20",
    valor: "min-w-[44px] text-26",
  },
} as const;

export type PorteContador = keyof typeof PORTES;

export type ContadorProps = {
  valor?: number;
  valorInicial?: number;
  min?: number;
  max?: number;
  passo?: number;
  aoMudar?: (valor: number) => void;
  porte?: PorteContador;
  /** aria-label dos botões, ex.: { menos: "Tirar uma placa da mesa 1", mais: "Somar uma placa à mesa 1" }. */
  rotulos: { menos: string; mais: string };
  /** Só o "−" (Mesas). */
  soMenos?: boolean;
  /** Unidade lida junto com o valor, ex.: "minutos". */
  unidade?: string;
  nome?: string;
  disabled?: boolean;
  className?: string;
};

export function Contador({
  valor,
  valorInicial = 0,
  min = 0,
  max,
  passo = 1,
  aoMudar,
  porte = "painel",
  rotulos,
  soMenos,
  unidade,
  nome,
  disabled,
  className,
}: ContadorProps) {
  const [solto, setSolto] = useState(valorInicial);
  const atual = valor ?? solto;
  const noMinimo = atual - passo < min;
  const noMaximo = max !== undefined && atual + passo > max;
  const estilo = PORTES[porte];

  function mudar(novo: number) {
    if (valor === undefined) setSolto(novo);
    aoMudar?.(novo);
  }

  const botao = clsx(
    "inline-flex shrink-0 items-center justify-center rounded-12 border border-borda-controle bg-azulejo-botao font-cond font-extrabold leading-none text-texto",
    estilo.botao,
    EFEITO_TOQUE,
  );

  return (
    <div className={clsx("inline-flex items-center gap-3", className)}>
      <button
        type="button"
        aria-label={rotulos.menos}
        disabled={disabled || noMinimo}
        onClick={() => {
          if (!noMinimo) mudar(atual - passo);
        }}
        className={botao}
      >
        −{passo}
      </button>
      <output
        aria-live="polite"
        className={clsx("text-center font-cond font-extrabold leading-none tabular-nums", estilo.valor)}
      >
        {formatarNumero(atual)}
        {unidade && <span className="sr-only"> {unidade}</span>}
      </output>
      {!soMenos && (
        <button
          type="button"
          aria-label={rotulos.mais}
          disabled={disabled || noMaximo}
          onClick={() => {
            if (!noMaximo) mudar(atual + passo);
          }}
          className={botao}
        >
          +{passo}
        </button>
      )}
      {nome && <input type="hidden" name={nome} value={atual} />}
    </div>
  );
}
