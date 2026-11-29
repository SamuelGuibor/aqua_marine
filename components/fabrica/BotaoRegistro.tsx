"use client";

import clsx from "clsx";
import type { ReactNode } from "react";

import { Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";

// Botão de registro com o `−1` ao lado (SCRUM-49, reusado no Teste em SCRUM-56). Um toque = um evento,
// sem confirmação; o número da legenda sobe na hora (estado otimista, quem chama passa a quantidade).
// O `−1` com contador zerado fica apagado (opacidade .4) e de fato desabilitado.
//
// Portes (medidas da tabela "Por largura" dos cards; celular primeiro, `tablet:` = em pé, `posto:` = deitado):
// - principal: `+ Placa boa` / `+ Pacote` — título 32/38/50, legenda 15/16/18, `−1` 72/88 px;
// - secundario: `+ Placa`, `+ Cabeça vazia`, `+ Caninho`, `+ Cabeçote` — título 26/30, `−1` 60 px;
// - perda: os 4 de perda da Injetora — título 16/18/20, `−1` 44/52 px.

export type PorteRegistro = "principal" | "secundario" | "perda";

/** Cor do botão: verde cheio, verde contorno, âmbar cheio, vermelho cheio. */
export type TomRegistro = "boa" | "boa-contorno" | "vazio" | "perda";

const TOM_MAIS: Record<TomRegistro, string> = {
  boa: "border-0 bg-boa text-boa-sobre",
  "boa-contorno": "border-2 border-boa bg-boa-fundo text-boa-claro-2",
  vazio: "border-0 bg-atencao text-atencao-sobre",
  perda: "border-0 bg-perda text-texto-branco",
};

const TOM_MENOS: Record<TomRegistro, string> = {
  boa: "border-boa bg-boa-fundo text-boa-claro-2",
  "boa-contorno": "border-boa bg-fundo text-boa-claro-2",
  vazio: "border-atencao bg-atencao-fundo text-atencao-claro-2",
  perda: "border-perda bg-perda-fundo text-perda-claro-2",
};

const PORTE = {
  principal: {
    raiz: "h-[120px] gap-2.5 tablet:h-auto",
    mais: "gap-3 rounded-22 px-3",
    titulo: "gap-2.5 text-32 tablet:text-38 largo:text-42 posto:text-50",
    icone: "h-[26px] w-[26px] tablet:h-[38px] tablet:w-[38px]",
    legenda: "text-15 tablet:text-16 posto:text-18",
    menos: "w-[72px] rounded-22 text-30 tablet:w-[88px] tablet:text-36",
  },
  secundario: {
    raiz: "min-h-0 gap-2",
    mais: "gap-1.5 rounded-18",
    titulo: "text-26 posto:text-30",
    icone: "",
    legenda: "text-14 posto:text-15",
    menos: "w-[60px] rounded-18 text-26",
  },
  perda: {
    raiz: "min-h-0 gap-1.5",
    mais: "gap-[3px] rounded-14",
    titulo: "text-16 tablet:text-18 posto:text-20",
    icone: "",
    legenda: "text-14 leading-[1.1]",
    menos: "w-[44px] rounded-14 text-22 tablet:w-[52px]",
  },
} as const;

export type BotaoRegistroProps = {
  porte: PorteRegistro;
  tom: TomRegistro;
  /** Título sem o "+" (ex.: "Placa boa 3 m"); o "+" entra pelo porte (ícone no principal, texto nos outros). */
  titulo: string;
  /** Linha de baixo (ex.: "1,5 m² · conta 2 ciclos · <b>240</b> no lote"). */
  legenda: ReactNode;
  aoMais: () => void;
  aoMenos: () => void;
  /** Saldo para tirar: sem ele o `−1` fica desabilitado. */
  podeMenos: boolean;
  /** `aria-label` do `−1` ("Tirar uma placa boa"). */
  rotuloMenos: string;
  className?: string;
};

export function BotaoRegistro({
  porte,
  tom,
  titulo,
  legenda,
  aoMais,
  aoMenos,
  podeMenos,
  rotuloMenos,
  className,
}: BotaoRegistroProps) {
  const p = PORTE[porte];
  return (
    <div className={clsx("flex min-w-0", p.raiz, className)}>
      <button
        type="button"
        onClick={aoMais}
        className={clsx(
          "flex min-w-0 flex-1 flex-col items-center justify-center text-center",
          TOM_MAIS[tom],
          p.mais,
          EFEITO_TOQUE,
        )}
      >
        <span
          className={clsx(
            "flex max-w-full items-center whitespace-nowrap font-cond font-extrabold leading-none",
            p.titulo,
          )}
        >
          {porte === "principal" ? (
            <>
              <Icone nome="mais" traco={3} tamanho={38} className={p.icone} />
              {titulo}
            </>
          ) : (
            `+ ${titulo}`
          )}
        </span>
        <span className={clsx("font-semibold", p.legenda)}>{legenda}</span>
      </button>
      <button
        type="button"
        onClick={aoMenos}
        disabled={!podeMenos}
        aria-label={rotuloMenos}
        className={clsx(
          "flex-none border-2 p-0 font-cond font-extrabold",
          TOM_MENOS[tom],
          p.menos,
          EFEITO_TOQUE,
        )}
      >
        −1
      </button>
    </div>
  );
}
