import clsx from "clsx";
import Link from "next/link";
import type { MouseEventHandler, ReactNode } from "react";

import type { SetorId } from "@/lib/dominio/tablets";

import { EFEITO_TOQUE } from "./estilos";

export type VarianteCartao = "padrao" | "parado" | "alerta" | "selecionado" | "aberto";

const VARIANTES: Record<VarianteCartao, string> = {
  padrao: "border-borda bg-cartao",
  parado: "border-atencao-borda bg-atencao-fundo-cartao",
  alerta: "border-perda-borda bg-perda-fundo",
  selecionado: "border-acao-selecao bg-cartao-selecionado",
  aberto: "border-borda-forte bg-cartao",
};

const HOVER: Record<VarianteCartao, string> = {
  padrao: "hover:border-acao-borda-fraca hover:bg-cartao-hover",
  parado: "hover:bg-atencao-fundo-cartao-hover",
  alerta: "hover:border-perda-linha",
  selecionado: "",
  aberto: "hover:bg-cartao-hover",
};

// Borda de cima na cor do setor (cartão de setor da fábrica).
const BORDA_SETOR: Record<SetorId, string> = {
  inj: "border-t-[6px] border-t-setor-inj",
  mon: "border-t-[6px] border-t-setor-mon",
  tes: "border-t-[6px] border-t-setor-tes",
};

const ESPACO = {
  nenhum: "",
  p: "p-4",
  // 16 no celular, 20 do tablet para cima (RH).
  m: "p-4 tablet:p-5",
  // 18 no celular, 26/22 do tablet para cima (Setores).
  g: "p-[18px] tablet:px-[22px] tablet:py-[26px]",
  // 20 no celular, 28/24 do tablet para cima (Área).
  gg: "p-5 tablet:px-6 tablet:py-7",
} as const;

const RAIO = {
  14: "rounded-14",
  16: "rounded-16",
  18: "rounded-18",
  20: "rounded-20",
  22: "rounded-22",
  24: "rounded-24",
} as const;

export type CartaoProps = {
  children?: ReactNode;
  variante?: VarianteCartao;
  bordaSetor?: SetorId;
  /** Elemento raiz. "a" precisa de `href`; "button" aceita `onClick`. Padrão "div". */
  como?: "div" | "section" | "article" | "li" | "a" | "button";
  href?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  espaco?: keyof typeof ESPACO;
  raio?: keyof typeof RAIO;
  className?: string;
  /** Para "button": aria-pressed; para "a": aria-current. */
  ativo?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
};

export function Cartao({
  children,
  variante = "padrao",
  bordaSetor,
  como = "div",
  href,
  onClick,
  espaco = "m",
  raio = 16,
  className,
  ativo,
  ...aria
}: CartaoProps) {
  const tocavel = como === "a" || como === "button";
  const classes = clsx(
    "block min-w-0 border",
    variante === "selecionado" && "border-2",
    VARIANTES[variante],
    bordaSetor && BORDA_SETOR[bordaSetor],
    ESPACO[espaco],
    RAIO[raio],
    tocavel && clsx("w-full text-left text-texto", HOVER[variante], EFEITO_TOQUE),
    className,
  );

  if (como === "a") {
    return (
      <Link
        href={href ?? "#"}
        onClick={onClick}
        aria-current={ativo ? "page" : undefined}
        className={classes}
        {...aria}
      >
        {children}
      </Link>
    );
  }
  if (como === "button") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={ativo}
        className={classes}
        {...aria}
      >
        {children}
      </button>
    );
  }
  const Raiz = como;
  return (
    <Raiz className={classes} {...aria}>
      {children}
    </Raiz>
  );
}
