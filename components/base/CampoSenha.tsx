"use client";

import clsx from "clsx";
import { useState } from "react";

import { CampoTexto, type CampoTextoProps } from "./CampoTexto";
import { EFEITO_TOQUE } from "./estilos";
import { Icone } from "./Icone";

// Campo de senha com o botão do olho: alterna password/text, troca o ícone e o aria-label.

export type CampoSenhaProps = Omit<CampoTextoProps, "type" | "fim"> & {
  /** Classe do botão do olho (tamanho por largura: "tablet:h-14 tablet:w-14 largo:h-12 largo:w-12"). Padrão 48×48. */
  classeOlho?: string;
};

export function CampoSenha({ classeOlho, disabled, ...campo }: CampoSenhaProps) {
  const [visivel, setVisivel] = useState(false);
  return (
    <CampoTexto
      {...campo}
      disabled={disabled}
      type={visivel ? "text" : "password"}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      fim={
        <button
          type="button"
          disabled={disabled}
          onClick={() => setVisivel((v) => !v)}
          aria-label={visivel ? "Esconder a senha" : "Mostrar a senha"}
          aria-pressed={visivel}
          className={clsx(
            "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-10 bg-azulejo-botao text-texto-2",
            EFEITO_TOQUE,
            classeOlho,
          )}
        >
          <Icone nome={visivel ? "olho-riscado" : "olho"} tamanho={24} />
        </button>
      }
    />
  );
}
