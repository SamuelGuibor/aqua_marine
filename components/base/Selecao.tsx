"use client";

import clsx from "clsx";
import type { ComponentPropsWithRef } from "react";

import { ALTURA_FIXA, type Altura, TEXTO, type TamanhoTexto, textoDaAltura } from "./estilos";
import { Icone } from "./Icone";
import { Moldura, type PropsDaMoldura, useIdsDoCampo } from "./Moldura";

// <select> nativo com rótulo, dica e erro. Opções por `opcoes` ou como filhos <option>.

export type OpcaoSelecao = { valor: string; texto: string; desabilitada?: boolean };

export type SelecaoProps = Omit<ComponentPropsWithRef<"select">, "size" | "className"> &
  PropsDaMoldura & {
    opcoes?: readonly OpcaoSelecao[];
    /** Primeira opção vazia, ex.: "Escolha o setor". */
    vazio?: string;
    /** Altura em px ou "toque". Padrão 56. */
    altura?: Altura;
    texto?: TamanhoTexto;
    /** Classe do <select> (altura e fonte por largura). */
    classeCaixa?: string;
  };

export function Selecao({
  rotulo,
  rotuloOculto,
  dica,
  erro,
  className,
  classeRotulo,
  opcoes,
  vazio,
  altura = 56,
  texto,
  classeCaixa,
  id: idPedido,
  disabled,
  children,
  "aria-describedby": descritoPor,
  ...select
}: SelecaoProps) {
  const { idDica, idErro, ...ids } = useIdsDoCampo(idPedido, { dica, erro }, descritoPor);
  return (
    <Moldura
      id={ids.id}
      idDica={idDica}
      idErro={idErro}
      rotulo={rotulo}
      rotuloOculto={rotuloOculto}
      dica={dica}
      erro={erro}
      className={className}
      classeRotulo={classeRotulo}
    >
      <div className={clsx("relative w-full", disabled && "opacity-60")}>
        <select
          {...select}
          {...ids}
          disabled={disabled}
          className={clsx(
            "w-full min-w-0 appearance-none rounded-12 border bg-fundo pl-4 pr-12 text-texto disabled:cursor-not-allowed",
            erro ? "border-perda-erro-campo" : "border-borda-forte",
            "focus-visible:border-acao-selecao",
            ALTURA_FIXA[altura],
            TEXTO[texto ?? textoDaAltura(altura)],
            classeCaixa,
          )}
        >
          {vazio !== undefined && <option value="">{vazio}</option>}
          {opcoes?.map((opcao) => (
            <option key={opcao.valor} value={opcao.valor} disabled={opcao.desabilitada}>
              {opcao.texto}
            </option>
          ))}
          {children}
        </select>
        <Icone
          nome="chevron-baixo"
          tamanho={20}
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-texto-apoio"
        />
      </div>
    </Moldura>
  );
}
