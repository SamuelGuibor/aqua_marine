"use client";

import clsx from "clsx";
import type { ReactNode } from "react";

import { Icone } from "@/components/base/Icone";

// Um dia da lista dos históricos (SCRUM-63): a linha inteira é o botão da sanfona (aria-expanded) e o detalhe abre
// no próprio cartão. Grade da linha: celular `64 · meio · 36` e tablet em pé `80 · meio · 40`, com as métricas numa
// 2ª fileira de ponta a ponta; a partir de 1024, uma faixa só `96 · meio · métricas · 40`. Recuo do detalhe: 132 px a
// partir de 1200 (alinha com a coluna do meio), sem recuo abaixo disso.

export type LinhaDiaProps = {
  id: string;
  /** `09/11`. */
  data: string;
  /** `segunda`, `terça · hoje`. */
  semana: string;
  meio: ReactNode;
  metricas: ReactNode;
  detalhe: ReactNode;
  aberto: boolean;
  /** Dia com alerta (Montagem, fechado com zero): cartão vermelho-escuro. */
  alerta?: boolean;
  aoAlternar: () => void;
};

export function LinhaDia({ id, data, semana, meio, metricas, detalhe, aberto, alerta, aoAlternar }: LinhaDiaProps) {
  const idDetalhe = `dia-${id}-detalhe`;
  return (
    <div
      data-dia={id}
      className={clsx(
        "shrink-0 overflow-hidden rounded-16 border",
        alerta ? "border-perda-borda bg-perda-fundo" : clsx("bg-cartao", aberto ? "border-borda-forte" : "border-borda"),
      )}
    >
      <button
        type="button"
        aria-expanded={aberto}
        aria-controls={aberto ? idDetalhe : undefined}
        onClick={aoAlternar}
        className={clsx(
          "grid w-full touch-manipulation items-center gap-x-3 gap-y-2.5 p-3 text-left transition-[filter,transform] duration-100",
          "grid-cols-[64px_minmax(0,1fr)_36px] [grid-template-areas:'data_meio_seta'_'met_met_met']",
          "tablet:grid-cols-[80px_minmax(0,1fr)_40px] tablet:gap-x-3.5 tablet:gap-y-3 tablet:px-[18px] tablet:py-3.5",
          "largo:grid-cols-[96px_minmax(0,1fr)_auto_40px] largo:gap-[18px] largo:[grid-template-areas:'data_meio_met_seta']",
          "hover:brightness-110 active:scale-[.99] active:brightness-90",
        )}
      >
        <span className="flex flex-col gap-0.5 [grid-area:data]">
          <b className="font-cond text-26 font-extrabold leading-none tablet:text-30">{data}</b>
          <span className="text-14 text-texto-apoio">{semana}</span>
        </span>
        <span className="flex min-w-0 flex-col gap-1.5 [grid-area:meio]">{meio}</span>
        <span className="flex min-w-0 justify-between gap-2.5 [grid-area:met] largo:justify-end largo:gap-[22px]">{metricas}</span>
        <span
          aria-hidden="true"
          className="inline-flex h-9 w-9 items-center justify-center rounded-10 bg-azulejo-botao text-texto-2 [grid-area:seta] tablet:h-10 tablet:w-10"
        >
          <Icone nome={aberto ? "chevron-cima" : "chevron-baixo"} tamanho={20} />
        </span>
      </button>
      {aberto && (
        <div
          id={idDetalhe}
          className="flex flex-col gap-3 border-t border-fundo-trilho px-3 pb-3.5 pt-3 tablet:px-[18px] tablet:pb-4 pc:pl-[132px]"
        >
          {detalhe}
        </div>
      )}
    </div>
  );
}
