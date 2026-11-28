import clsx from "clsx";
import Link from "next/link";
import type { ComponentPropsWithRef, ReactNode } from "react";

import {
  ALTURA_MINIMA,
  type Altura,
  EFEITO_TOQUE,
  LARGURA_QUADRADA,
  TEXTO,
  type TamanhoTexto,
  textoDaAltura,
} from "./estilos";
import { Icone, type NomeIcone } from "./Icone";

// Botão do sistema. Com `href` vira <Link> (navegação); sem, é <button>.
// Server Component: onClick só funciona quando quem usa é um Client Component.

export type VarianteBotao =
  | "primario"
  | "secundario"
  | "contorno"
  | "atencao"
  | "perigo"
  | "tracejado"
  | "texto";

const VARIANTES: Record<VarianteBotao, string> = {
  primario: "border border-transparent bg-acao font-bold text-texto-branco",
  secundario: "border border-borda-controle bg-azulejo-botao font-semibold text-texto",
  contorno: "border border-borda-controle bg-transparent font-semibold text-texto",
  atencao: "border border-atencao-borda bg-transparent font-semibold text-atencao-claro",
  perigo: "border border-perda-borda bg-transparent font-semibold text-perda-claro",
  tracejado: "border border-dashed border-borda-forte bg-transparent font-semibold text-texto",
  texto: "border border-transparent bg-transparent font-semibold text-acao-claro underline-offset-4 hover:underline",
};

const ESPACO: Record<"p" | "m" | "g", string> = {
  p: "px-4",
  m: "px-5",
  g: "px-6",
};

function espacoDaAltura(altura: Altura): "p" | "m" | "g" {
  if (altura === "toque" || altura <= 48) return "p";
  if (altura <= 56) return "m";
  return "g";
}

type PropsDoBotao = Omit<ComponentPropsWithRef<"button">, "children"> & {
  children?: ReactNode;
  variante?: VarianteBotao;
  /** Altura mínima em px, ou "toque" (48 celular / 44 tablet / 40 PC com mouse). Padrão "toque". */
  altura?: Altura;
  /** Fonte do rótulo; padrão pela altura (16, 17, 19 ou 21). Por largura: className="tablet:text-21". */
  texto?: TamanhoTexto;
  /** Ícone antes do rótulo. */
  icone?: NomeIcone;
  /** Ícone depois do rótulo (ex.: seta do "Entrar"). */
  iconeDepois?: NomeIcone;
  tamanhoIcone?: number;
  /** Só o ícone: o botão fica quadrado e precisa de aria-label. */
  soIcone?: boolean;
  larguraTotal?: boolean;
  raio?: 10 | 12;
  /** Desabilita e mostra o ícone girando; aria-busy. */
  carregando?: boolean;
  /** Vira <Link>. */
  href?: string;
  replace?: boolean;
  prefetch?: boolean;
};

export type BotaoProps = PropsDoBotao;

export function classesDoBotao({
  variante = "primario",
  altura = "toque",
  texto,
  soIcone,
  larguraTotal,
  raio = 12,
}: Pick<
  PropsDoBotao,
  "variante" | "altura" | "texto" | "soIcone" | "larguraTotal" | "raio"
>) {
  return clsx(
    "inline-flex select-none items-center justify-center gap-2.5 text-center leading-tight no-underline",
    raio === 10 ? "rounded-10" : "rounded-12",
    VARIANTES[variante],
    ALTURA_MINIMA[altura],
    TEXTO[texto ?? textoDaAltura(altura)],
    soIcone ? clsx(LARGURA_QUADRADA[altura], "px-0") : ESPACO[espacoDaAltura(altura)],
    larguraTotal && "w-full",
    EFEITO_TOQUE,
  );
}

export function Botao({
  children,
  variante,
  altura,
  texto,
  icone,
  iconeDepois,
  tamanhoIcone = 20,
  soIcone,
  larguraTotal,
  raio,
  carregando,
  href,
  replace,
  prefetch,
  className,
  type = "button",
  disabled,
  ...resto
}: BotaoProps) {
  const classes = clsx(
    classesDoBotao({ variante, altura, texto, soIcone, larguraTotal, raio }),
    className,
  );

  const miolo = (
    <>
      {carregando ? (
        <Icone nome="atualizar" tamanho={tamanhoIcone} className="animate-spin" />
      ) : (
        icone && <Icone nome={icone} tamanho={tamanhoIcone} />
      )}
      {children}
      {iconeDepois && <Icone nome={iconeDepois} tamanho={tamanhoIcone} />}
    </>
  );

  if (href && !disabled) {
    // Atributos de <button> que não existem em <a> ficam de fora.
    const doLink: Record<string, unknown> = { ...resto };
    for (const chave of ["form", "formAction", "name", "value", "ref"]) delete doLink[chave];
    return (
      <Link
        href={href}
        replace={replace}
        prefetch={prefetch}
        className={classes}
        {...(doLink as Omit<ComponentPropsWithRef<"a">, "href">)}
      >
        {miolo}
      </Link>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      className={classes}
      {...resto}
    >
      {miolo}
    </button>
  );
}
