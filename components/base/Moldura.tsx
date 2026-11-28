"use client";

import clsx from "clsx";
import { type ReactNode, useId } from "react";

import { Icone } from "./Icone";

// Rótulo, dica e erro em volta de um campo. Usado por CampoTexto, CampoSenha, Selecao e CampoBusca.
// Liga aria-describedby (dica + erro) e aria-invalid no controle.

export type PropsDaMoldura = {
  rotulo?: ReactNode;
  /** Rótulo só para leitor de tela (busca com lupa, por exemplo). */
  rotuloOculto?: boolean;
  dica?: ReactNode;
  /** Mensagem de erro: aparece embaixo do campo, em texto, e marca o campo como inválido. */
  erro?: ReactNode;
  /** Classe da raiz (largura, margem). */
  className?: string;
  /** Classe do rótulo (tamanho por largura). */
  classeRotulo?: string;
};

export type IdsDoCampo = {
  id: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
};

export function useIdsDoCampo(
  idPedido: string | undefined,
  { dica, erro }: Pick<PropsDaMoldura, "dica" | "erro">,
  descritoPor?: string,
): IdsDoCampo & { idDica: string; idErro: string } {
  const gerado = useId();
  const id = idPedido ?? gerado;
  const idDica = `${id}-dica`;
  const idErro = `${id}-erro`;
  const descricao = [descritoPor, dica ? idDica : null, erro ? idErro : null]
    .filter(Boolean)
    .join(" ");
  return {
    id,
    idDica,
    idErro,
    "aria-invalid": erro ? true : undefined,
    "aria-describedby": descricao || undefined,
  };
}

export function Moldura({
  id,
  idDica,
  idErro,
  rotulo,
  rotuloOculto,
  dica,
  erro,
  className,
  classeRotulo,
  children,
}: PropsDaMoldura & { id: string; idDica: string; idErro: string; children: ReactNode }) {
  return (
    <div className={clsx("flex min-w-0 flex-col gap-2", className)}>
      {rotulo && (
        <label
          htmlFor={id}
          className={clsx(
            rotuloOculto ? "sr-only" : "text-17 font-semibold text-texto",
            classeRotulo,
          )}
        >
          {rotulo}
        </label>
      )}
      {children}
      {dica && (
        <p id={idDica} className="text-15 leading-snug text-texto-apoio">
          {dica}
        </p>
      )}
      {erro && (
        <p id={idErro} className="flex items-start gap-2 text-15 font-semibold leading-snug text-perda-claro">
          <Icone nome="alerta" tamanho={18} className="mt-px" />
          <span>{erro}</span>
        </p>
      )}
    </div>
  );
}

/** Caixa do campo: borda, fundo, foco (contorno do tema quando o controle de dentro tem foco) e erro. */
export function classesDaCaixa({
  erro,
  disabled,
}: {
  erro?: unknown;
  disabled?: boolean;
}) {
  return clsx(
    // Contorno por ring (sombra por dentro): o <input> ocupa a altura toda da caixa e mede o alvo de toque inteiro.
    "flex w-full min-w-0 items-center gap-2 rounded-12 bg-fundo ring-1 ring-inset",
    "has-[input:focus-visible]:ring-acao-selecao has-[input:focus-visible]:outline has-[input:focus-visible]:outline-[3px] has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-acao-claro-2",
    erro ? "ring-perda-erro-campo" : "ring-borda-forte",
    disabled && "cursor-not-allowed opacity-60",
  );
}
