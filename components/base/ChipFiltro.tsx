"use client";

import clsx from "clsx";
import Link from "next/link";

import { EFEITO_TOQUE } from "./estilos";
import { Icone } from "./Icone";

// Filtro ativo com "tirar": o chip inteiro tira o filtro.
// Com `hrefTirar` é um <Link replace> (a URL sem o filtro); com `aoTirar`, um botão.

export type ChipFiltroProps = {
  /** O que está filtrado, ex.: "3 m". */
  rotulo: string;
  aoTirar?: () => void;
  hrefTirar?: string;
  /** aria-label; padrão "Tirar filtro <rotulo>". */
  rotuloTirar?: string;
  className?: string;
};

export function ChipFiltro({ rotulo, aoTirar, hrefTirar, rotuloTirar, className }: ChipFiltroProps) {
  const classes = clsx(
    "h-toque inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-borda-acao bg-cartao-selecionado pl-4 pr-3 text-15 font-semibold text-acao-claro-2",
    EFEITO_TOQUE,
    className,
  );
  const aria = rotuloTirar ?? `Tirar filtro ${rotulo}`;
  const miolo = (
    <>
      <span aria-hidden="true">{rotulo}</span>
      <Icone nome="x" tamanho={18} traco={2.5} />
    </>
  );

  if (hrefTirar) {
    return (
      <Link href={hrefTirar} replace scroll={false} aria-label={aria} className={classes}>
        {miolo}
      </Link>
    );
  }
  return (
    <button type="button" onClick={aoTirar} aria-label={aria} className={classes}>
      {miolo}
    </button>
  );
}
