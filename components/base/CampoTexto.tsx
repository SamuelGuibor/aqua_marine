"use client";

import clsx from "clsx";
import type { ComponentPropsWithRef, ReactNode } from "react";

import { ALTURA_FIXA, type Altura, TEXTO, type TamanhoTexto, textoDaAltura } from "./estilos";
import { Icone, type NomeIcone } from "./Icone";
import { classesDaCaixa, Moldura, type PropsDaMoldura, useIdsDoCampo } from "./Moldura";

// Campo de texto com rótulo, dica e erro. Aceita tudo de <input> (ref, name, value, onChange, autoComplete…).
// Altura e fonte por largura: altura={60} classeCaixa="tablet:h-[68px] largo:h-[60px]" classeEntrada="tablet:text-21 largo:text-19".

export type CampoTextoProps = Omit<ComponentPropsWithRef<"input">, "size" | "className"> &
  PropsDaMoldura & {
    /** Altura da caixa em px, ou "toque" (48/44/40). Padrão 56. */
    altura?: Altura;
    /** Fonte do que se digita; padrão pela altura. */
    texto?: TamanhoTexto;
    /** Classe da caixa (altura por largura). */
    classeCaixa?: string;
    /** Classe do <input> (fonte por largura, espaçamento de letra). */
    classeEntrada?: string;
    /** Ícone à esquerda, dentro da caixa. */
    icone?: NomeIcone;
    /** Conteúdo à direita, dentro da caixa (ex.: botão do olho). */
    fim?: ReactNode;
  };

export function CampoTexto({
  rotulo,
  rotuloOculto,
  dica,
  erro,
  className,
  classeRotulo,
  altura = 56,
  texto,
  classeCaixa,
  classeEntrada,
  icone,
  fim,
  id: idPedido,
  type = "text",
  disabled,
  "aria-describedby": descritoPor,
  ...entrada
}: CampoTextoProps) {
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
      <div
        className={clsx(
          classesDaCaixa({ erro, disabled }),
          ALTURA_FIXA[altura],
          icone ? "pl-3" : "pl-4",
          fim ? "pr-1.5" : "pr-4",
          classeCaixa,
        )}
      >
        {icone && <Icone nome={icone} tamanho={20} className="text-texto-apoio" />}
        <input
          {...entrada}
          {...ids}
          type={type}
          disabled={disabled}
          className={clsx(
            "h-full min-w-0 flex-1 bg-transparent text-texto outline-none placeholder:text-texto-placeholder disabled:cursor-not-allowed read-only:text-texto-2",
            TEXTO[texto ?? textoDaAltura(altura)],
            classeEntrada,
          )}
        />
        {fim}
      </div>
    </Moldura>
  );
}
