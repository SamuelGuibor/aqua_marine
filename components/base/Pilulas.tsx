"use client";

import clsx from "clsx";
import { useState } from "react";

import type { SetorId } from "@/lib/dominio/tablets";

import { ALTURA_MINIMA, EFEITO_TOQUE } from "./estilos";
import { Icone } from "./Icone";

// Pílulas de escolha única ou múltipla (botões com aria-pressed).
// Controlada (`valor`/`valores` + `aoMudar`) ou solta (`valorInicial`/`valoresIniciais`).
// Com `nome`, manda as escolhas num <form> por campos escondidos.

export type OpcaoPilula = {
  valor: string;
  texto: string;
  /** Quadradinho na cor do setor. */
  setor?: SetorId;
  desabilitada?: boolean;
};

const COR_SETOR: Record<SetorId, string> = {
  inj: "bg-setor-inj",
  mon: "bg-setor-mon",
  tes: "bg-setor-tes",
};

type Comum = {
  /** Nome do grupo (aria-label). */
  rotulo: string;
  opcoes: readonly OpcaoPilula[];
  nome?: string;
  altura?: 40 | 44 | 48 | "toque";
  disabled?: boolean;
  className?: string;
};

type Unica = Comum & {
  multipla?: false;
  valor?: string | null;
  valorInicial?: string | null;
  aoMudar?: (valor: string) => void;
};

type Multipla = Comum & {
  multipla: true;
  valores?: readonly string[];
  valoresIniciais?: readonly string[];
  aoMudar?: (valores: string[]) => void;
};

export type PilulasProps = Unica | Multipla;

export function Pilulas(props: PilulasProps) {
  const { rotulo, opcoes, nome, altura = "toque", disabled, className } = props;

  const [solto, setSolto] = useState<string[]>(() =>
    props.multipla
      ? [...(props.valoresIniciais ?? [])]
      : props.valorInicial
        ? [props.valorInicial]
        : [],
  );

  const escolhidos: readonly string[] = props.multipla
    ? (props.valores ?? solto)
    : props.valor !== undefined
      ? props.valor === null
        ? []
        : [props.valor]
      : solto;

  function tocar(valor: string) {
    if (props.multipla) {
      const novos = escolhidos.includes(valor)
        ? escolhidos.filter((v) => v !== valor)
        : [...escolhidos, valor];
      if (props.valores === undefined) setSolto(novos);
      props.aoMudar?.(novos);
    } else {
      if (props.valor === undefined) setSolto([valor]);
      props.aoMudar?.(valor);
    }
  }

  return (
    <div role="group" aria-label={rotulo} className={clsx("flex flex-wrap gap-2", className)}>
      {opcoes.map((opcao) => {
        const ativa = escolhidos.includes(opcao.valor);
        return (
          <button
            key={opcao.valor}
            type="button"
            aria-pressed={ativa}
            disabled={disabled || opcao.desabilitada}
            onClick={() => tocar(opcao.valor)}
            className={clsx(
              "inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-4 text-15 font-semibold",
              ALTURA_MINIMA[altura],
              ativa
                ? "border-acao-selecao bg-cartao-selecionado text-acao-claro-2"
                : "border-borda-controle bg-transparent text-texto-2",
              EFEITO_TOQUE,
            )}
          >
            {opcao.setor ? (
              <span aria-hidden="true" className={clsx("h-2.5 w-2.5 rounded-3", COR_SETOR[opcao.setor])} />
            ) : (
              ativa && <Icone nome="check" tamanho={16} traco={2.5} />
            )}
            {opcao.texto}
          </button>
        );
      })}
      {nome && escolhidos.map((v) => <input key={v} type="hidden" name={nome} value={v} />)}
    </div>
  );
}
