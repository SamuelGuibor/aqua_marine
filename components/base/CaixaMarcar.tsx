"use client";

import clsx from "clsx";
import { type ComponentPropsWithRef, type ReactNode, useId } from "react";

import { Icone } from "./Icone";

// Caixa de marcar: o <input type="checkbox"> fica para o leitor de tela e o teclado;
// a caixa desenhada e o rótulo formam o alvo de toque (h-toque).

export type CaixaMarcarProps = Omit<ComponentPropsWithRef<"input">, "type" | "className"> & {
  rotulo: ReactNode;
  dica?: ReactNode;
  erro?: ReactNode;
  className?: string;
};

export function CaixaMarcar({
  rotulo,
  dica,
  erro,
  className,
  id: idPedido,
  disabled,
  "aria-describedby": descritoPor,
  ...entrada
}: CaixaMarcarProps) {
  const gerado = useId();
  const id = idPedido ?? gerado;
  const idDica = `${id}-dica`;
  const idErro = `${id}-erro`;
  const descricao = [descritoPor, dica ? idDica : null, erro ? idErro : null].filter(Boolean).join(" ");

  return (
    <div className={clsx("flex min-w-0 flex-col gap-1", className)}>
      <label
        htmlFor={id}
        className={clsx(
          "h-toque inline-flex items-center gap-3 text-17 text-texto",
          disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
        )}
      >
        <span className="relative inline-flex h-6 w-6 shrink-0">
          <input
            {...entrada}
            id={id}
            type="checkbox"
            disabled={disabled}
            aria-invalid={erro ? true : undefined}
            aria-describedby={descricao || undefined}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={clsx(
              "absolute inset-0 rounded-6 border-2 bg-fundo transition-colors",
              erro ? "border-perda-erro-campo" : "border-borda-forte",
              "peer-checked:border-acao peer-checked:bg-acao",
              "peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-acao-claro-2",
            )}
          />
          <Icone
            nome="check"
            tamanho={18}
            traco={3}
            className="absolute left-[3px] top-[3px] text-texto-branco opacity-0 peer-checked:opacity-100"
          />
        </span>
        <span className="min-w-0">{rotulo}</span>
      </label>
      {dica && (
        <p id={idDica} className="pl-9 text-15 leading-snug text-texto-apoio">
          {dica}
        </p>
      )}
      {erro && (
        <p id={idErro} className="flex items-start gap-2 pl-9 text-15 font-semibold leading-snug text-perda-claro">
          <Icone nome="alerta" tamanho={18} className="mt-px" />
          <span>{erro}</span>
        </p>
      )}
    </div>
  );
}
