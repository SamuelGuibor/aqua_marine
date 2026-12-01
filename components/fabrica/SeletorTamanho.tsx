"use client";

import clsx from "clsx";

import { EFEITO_TOQUE } from "@/components/base/estilos";
import { formatarArea, formatarMedida, formatarNumero } from "@/lib/formatar";

import type { MedidaDaTela } from "./contas";

// Seletor "TAMANHO" do cartão do lote/pacote (SCRUM-50, reusado no Teste em SCRUM-57): quatro botões
// `3 m · 1,5 m²` com `{N} hoje · {m²} m²`; o atual em azul cheio (`aria-pressed`). Tocar no atual não faz nada;
// tocar em outro pede a confirmação (quem chama decide). 4 em linha no posto, 2×2 abaixo; a dica some abaixo do posto.

export type SeletorTamanhoProps = {
  /** "lote" (Injetora) ou "pacote" (Teste). */
  nome: "lote" | "pacote";
  /** `produzido hoje em cada tamanho` / `embalado hoje em cada tamanho`. */
  dica: string;
  tamanhos: readonly { medida: MedidaDaTela; placas: number }[];
  atual: number;
  aoEscolher: (medidaId: number) => void;
  /** Cor do rótulo `TAMANHO` (a do setor). */
  corRotulo: string;
};

export function SeletorTamanho({ nome, dica, tamanhos, atual, aoEscolher, corRotulo }: SeletorTamanhoProps) {
  return (
    <div className="flex flex-none flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2 leading-[18px]">
        <span className="flex items-baseline gap-2">
          <span className={clsx("text-14 font-bold tracking-[0.1em]", corRotulo)}>TAMANHO</span>
          <span className="text-14 text-texto-apoio">trocar não fecha o {nome}</span>
        </span>
        <span className="hidden text-14 text-texto-apoio posto:inline">{dica}</span>
      </div>
      <div role="group" aria-label={`Tamanho da placa do ${nome}`} className="grid grid-cols-2 gap-2 posto:grid-cols-4">
        {tamanhos.map(({ medida, placas }) => {
          const ativo = medida.id === atual;
          return (
            <button
              key={medida.id}
              type="button"
              aria-pressed={ativo}
              onClick={() => {
                if (!ativo) aoEscolher(medida.id);
              }}
              className={clsx(
                "flex min-h-[64px] min-w-0 flex-col items-start justify-center gap-1 rounded-12 px-3 text-left",
                ativo
                  ? "border-2 border-acao-claro bg-acao text-texto-branco"
                  : "border border-borda-controle bg-azulejo-botao text-texto",
                EFEITO_TOQUE,
              )}
            >
              <span className="flex items-baseline gap-2">
                <span className="font-cond text-26 font-extrabold leading-none">
                  {formatarMedida(medida.metros, "curta")}
                </span>
                <span className="text-15 font-semibold opacity-85">{formatarArea(medida.area)}</span>
              </span>
              <span className="max-w-full truncate text-14 leading-[1.1] opacity-85">
                {formatarNumero(placas)} hoje · {formatarArea(placas * medida.area)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
