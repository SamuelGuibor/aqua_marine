"use client";

import clsx from "clsx";
import { useEffect, useId, useRef } from "react";

import { Botao } from "@/components/base";

// Confirmação dentro do próprio painel (sem modal) para as ações de risco do Admin:
// diz o que vai acontecer, com "Cancelar" e o botão de confirmar. Ao abrir, o foco vai para "Cancelar".

export type ConfirmacaoEmbutidaProps = {
  tom: "atencao" | "perigo";
  titulo: string;
  texto: string;
  rotuloConfirmar: string;
  aoConfirmar: () => void;
  aoCancelar: () => void;
  carregando?: boolean;
  /** Recusa do servidor ("último administrador"), embaixo do texto. */
  erro?: string | null;
};

export function ConfirmacaoEmbutida({
  tom,
  titulo,
  texto,
  rotuloConfirmar,
  aoConfirmar,
  aoCancelar,
  carregando,
  erro,
}: ConfirmacaoEmbutidaProps) {
  const id = useId();
  const cancelar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelar.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      role="group"
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-d`}
      className={clsx(
        "flex flex-col gap-3 rounded-14 border p-4",
        tom === "atencao" ? "border-atencao-borda bg-atencao-fundo" : "border-perda-borda bg-perda-fundo",
      )}
    >
      <p id={`${id}-t`} className={clsx("text-17 font-bold", tom === "atencao" ? "text-atencao-claro" : "text-perda-claro")}>
        {titulo}
      </p>
      <p id={`${id}-d`} className="text-16 leading-snug text-texto-2">
        {texto}
      </p>
      {erro && (
        <p role="alert" className="text-15 font-semibold text-perda-claro">
          {erro}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <Botao ref={cancelar} variante="contorno" altura={52} texto={17} onClick={aoCancelar} disabled={carregando}>
          Cancelar
        </Botao>
        <Botao variante={tom} altura={52} texto={17} onClick={aoConfirmar} carregando={carregando}>
          {rotuloConfirmar}
        </Botao>
      </div>
    </div>
  );
}
