"use client";

import clsx from "clsx";
import type { ReactNode } from "react";

import { Azulejo, GradeAzulejos } from "@/components/base";
import { BarraProgresso } from "@/components/graficos/BarraProgresso";
import { formatarNumero } from "@/lib/formatar";

import type { ItemAzulejo, MetaDoDia, SetorDaTela } from "./contas";

// Peças dos cartões "LOTE ATUAL" / "PACOTE ATUAL" e "RESUMO DO DIA" das telas de operador (SCRUM-49, 52, 56):
// o cartão com a linha do título (44 px), o herói do lote e o do dia, e a grade de azulejos por largura.

/** Cor dos títulos e dos números grandes de cada setor. */
export const COR_DO_SETOR: Record<SetorDaTela, { titulo: string; numero: string; barra: string }> = {
  inj: { titulo: "text-setor-inj-claro", numero: "text-acao-claro-2", barra: "bg-setor-inj" },
  tes: { titulo: "text-setor-tes-claro", numero: "text-setor-tes-claro", barra: "bg-setor-tes" },
};

/** "Fechar lote" / "Fechar pacote" da linha do título: contorno azul, 44 px (48 no celular, alvo de toque mínimo). */
export const CLASSE_FECHAR_LOTE =
  "min-h-[48px] tablet:min-h-[44px] flex-none rounded-12 border border-acao bg-acao-fundo px-[18px] text-16 font-semibold text-acao-claro-2";

/**
 * `Fechar dia…` na linha do título: 124 px e 14 px (quebra em 2 linhas) abaixo do posto; 1 linha e 16 px no posto.
 * 48 px de altura no celular (alvo de toque mínimo), 44 do tablet para cima.
 */
export const CLASSE_FECHAR_DIA =
  "!min-h-[48px] tablet:!min-h-[44px] max-w-[124px] flex-none !px-2.5 !text-14 leading-[1.15] posto:max-w-none posto:!px-4 posto:!text-16";

export type CartaoFabricaProps = {
  /** `aria-label` da seção ("Lote atual"). */
  rotulo: string;
  titulo: string;
  setor: SetorDaTela;
  /** À direita do título ("Fechar lote", "Fechar dia…"). */
  acao?: ReactNode;
  children: ReactNode;
};

export function CartaoFabrica({ rotulo, titulo, setor, acao, children }: CartaoFabricaProps) {
  return (
    <section
      aria-label={rotulo}
      data-cartao-fabrica=""
      className="flex min-h-0 min-w-0 flex-col gap-3.5 rounded-18 border border-borda bg-cartao p-4"
    >
      {/* flex-wrap: uma ação larga (a confirmação "Fechar o dia com zero?") desce para a linha de baixo. */}
      <div className="flex min-h-[44px] flex-none flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className={clsx("whitespace-nowrap text-15 font-bold tracking-[0.1em]", COR_DO_SETOR[setor].titulo)}>
          {titulo}
        </span>
        {acao}
      </div>
      {children}
    </section>
  );
}

/** Herói do lote/pacote: número (64) à esquerda, tamanho (40) à direita. */
export function HeroiDoLote({
  setor,
  numero,
  legenda,
  tamanho,
  porPlaca,
}: {
  setor: SetorDaTela;
  numero: number;
  legenda: string;
  tamanho: string;
  porPlaca: string;
}) {
  return (
    <div className="flex h-[79px] flex-none items-stretch justify-between gap-3">
      <div className="flex min-w-0 flex-col justify-between">
        <span className="font-cond text-64 font-extrabold leading-[0.95]">{formatarNumero(numero)}</span>
        <span className="text-15 font-semibold leading-[18px] text-boa-claro">{legenda}</span>
      </div>
      <div className="flex flex-none flex-col items-end justify-between">
        <span className={clsx("font-cond text-40 font-extrabold leading-[1.2]", COR_DO_SETOR[setor].numero)}>
          {tamanho}
        </span>
        <span className="text-15 leading-[18px] text-texto-apoio">{porPlaca}</span>
      </div>
    </div>
  );
}

/** Herói do dia: `{valor} / {meta}` + legenda, `%` à direita e a barra de 10 px (travada em 100). */
export function HeroiDoDia({
  setor,
  meta,
  legenda,
  rotuloBarra,
}: {
  setor: SetorDaTela;
  meta: MetaDoDia;
  legenda: string;
  rotuloBarra: string;
}) {
  return (
    <div className="flex flex-none flex-col justify-between gap-2 posto:h-[79px] posto:gap-0">
      <div className="flex items-end justify-between gap-3">
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 posto:flex-nowrap">
          <span className="whitespace-nowrap font-cond text-64 font-extrabold leading-[0.95]">
            {formatarNumero(meta.valor)}
            <span className="text-26 font-semibold text-texto-apoio"> / {formatarNumero(meta.meta)}</span>
          </span>
          <span className="text-15 font-semibold text-boa-claro">{legenda}</span>
        </span>
        <span className={clsx("flex-none font-cond text-40 font-extrabold leading-[1.2]", COR_DO_SETOR[setor].numero)}>
          {meta.pct === null ? "—" : `${formatarNumero(meta.pct)}%`}
        </span>
      </div>
      <BarraProgresso pct={meta.pctBarra} altura={10} cor={COR_DO_SETOR[setor].barra} rotulo={rotuloBarra} />
    </div>
  );
}

/**
 * Azulejos do lote (6: 2×3 abaixo de 1024, 3×2 do 1024 para cima) ou do dia (12: 2×6, 3×4 de 1024, 4×3 no posto).
 * Linhas de 56 px fixas no celular, mín. 56 no tablet e mín. 52 no posto (esticam para encher o cartão).
 */
export function AzulejosDaTela({ itens, tipo }: { itens: readonly ItemAzulejo[]; tipo: "lote" | "dia" }) {
  return (
    <GradeAzulejos
      colunas={tipo === "lote" ? { base: 2, largo: 3 } : { base: 2, largo: 3, posto: 4 }}
      // `azulejos-da-tela`: com a faixa de pausado aberta o mínimo das linhas desce (app/globals.css, SCRUM-61).
      className="azulejos-da-tela auto-rows-[56px] tablet:flex-1 tablet:auto-rows-[minmax(56px,1fr)] posto:auto-rows-[minmax(52px,1fr)]"
    >
      {itens.map((i) => (
        <Azulejo key={i.rotulo} rotulo={i.rotulo} valor={i.valor} tom={i.tom} className="!py-0" />
      ))}
    </GradeAzulejos>
  );
}
