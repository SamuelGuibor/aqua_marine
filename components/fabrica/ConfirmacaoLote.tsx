"use client";

import clsx from "clsx";
import { useEffect, useRef } from "react";

import { EFEITO_TOQUE } from "@/components/base/estilos";

// Confirmação de fechamento do lote/pacote (SCRUM-50 e SCRUM-57): painel azul **dentro do cartão**, no lugar dos
// azulejos e do seletor; não é modal (o resto da tela continua ativo). `Cancelar` à esquerda e o principal no
// resto, no posto; empilhados (principal em cima) abaixo do posto. Ao abrir, o foco vai para o título
// (o botão "Fechar lote" do título some e o foco não se perde).

export type ConfirmacaoLoteProps = {
  /** `aria-label` do grupo ("Confirmar fechamento do lote"). */
  rotulo: string;
  titulo: string;
  resumo: string;
  /** "Fechar lote" / "Fechar e começar 4 m". */
  textoConfirmar: string;
  aoConfirmar: () => void;
  aoCancelar: () => void;
};

export function ConfirmacaoLote({ rotulo, titulo, resumo, textoConfirmar, aoConfirmar, aoCancelar }: ConfirmacaoLoteProps) {
  const refTitulo = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    refTitulo.current?.focus({ preventScroll: true });
  }, [titulo]);

  return (
    <div
      role="group"
      aria-label={rotulo}
      className="flex min-h-0 flex-1 flex-col gap-2.5 rounded-14 border-2 border-acao bg-acao-fundo p-4"
    >
      <span
        ref={refTitulo}
        tabIndex={-1}
        className="font-cond text-28 font-extrabold leading-[1.1] text-texto-branco outline-none"
      >
        {titulo}
      </span>
      <span className="flex-1 text-16 leading-[1.45] text-acao-claro-2">{resumo}</span>
      <div className="flex flex-none flex-col-reverse gap-2.5 posto:flex-row">
        <button
          type="button"
          onClick={aoCancelar}
          className={clsx(
            "min-h-[60px] rounded-12 border border-acao-borda-fraca bg-transparent px-7 text-18 font-semibold text-acao-claro-2 posto:flex-none",
            EFEITO_TOQUE,
          )}
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={aoConfirmar}
          className={clsx(
            "min-h-[60px] min-w-0 flex-1 rounded-12 border-0 bg-acao px-3 font-cond text-24 font-extrabold text-texto-branco",
            EFEITO_TOQUE,
          )}
        >
          {textoConfirmar}
        </button>
      </div>
    </div>
  );
}
