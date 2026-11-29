"use client";

import clsx from "clsx";
import { useId } from "react";

import { EFEITO_TOQUE } from "@/components/base/estilos";

import { IconeRH, type NomeIconeRH } from "../IconeRH";
import type { IdNumero, NumeroDeHoje } from "./contas";

// "Números de hoje" (SCRUM-67): 4 cartões em linha (valor 38) no PC e no tablet, 2 × 2 (valor 32) no celular.
// O botão "i" (40/44/48) abre a conta dentro do cartão; uma dica aberta por vez (quem chama guarda qual).

const ICONE: Record<IdNumero, NomeIconeRH> = {
  area: "area",
  eficiencia: "eficiencia",
  aprovacao: "aprovacao",
  estoque: "pedidos",
};

function CartaoNumero({ numero, aberta, aoAlternar }: { numero: NumeroDeHoje; aberta: boolean; aoAlternar: () => void }) {
  const idDica = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-14 border border-borda bg-cartao px-3 pb-3.5 pt-3 tablet:px-4 tablet:pb-4 tablet:pt-3.5">
      <span className="flex min-h-9 items-start gap-1.5 text-14 font-semibold text-texto-2 tablet:min-h-10 tablet:items-center tablet:gap-2 tablet:text-15">
        <IconeRH nome={ICONE[numero.id]} className="mt-0.5 text-texto-apoio tablet:mt-0" />
        <span className="min-w-0">{numero.rotulo.replace(/ m$/, "\u00a0m")}</span>
        <button
          type="button"
          onClick={aoAlternar}
          title={numero.dica}
          aria-label={`${numero.rotulo}, como é calculado: ${numero.dica}`}
          aria-expanded={aberta}
          aria-controls={aberta ? idDica : undefined}
          className={clsx(
            "-my-3 -mr-2.5 ml-auto inline-flex size-12 shrink-0 items-center justify-center rounded-10",
            "tablet:m-0 tablet:ml-auto tablet:size-11 pc:size-10 tablet:toque:size-11",
            aberta ? "bg-cartao-selecionado text-texto" : "text-texto-apoio hover:bg-cartao-selecionado hover:text-texto",
            EFEITO_TOQUE,
          )}
        >
          <IconeRH nome="info" />
        </button>
      </span>
      <span className="flex flex-wrap items-baseline gap-x-1.5 whitespace-nowrap">
        <b className="font-cond text-32 font-extrabold leading-none tablet:text-38">{numero.valor}</b>
        {numero.unidade && <span className="text-16 font-semibold text-texto-apoio">{numero.unidade}</span>}
      </span>
      <small className="text-14 text-texto-apoio">{numero.nota}</small>
      {aberta && (
        <span
          id={idDica}
          className="rounded-8 border border-borda-acao bg-acao-fundo-dica px-2.5 py-2 text-14 leading-[1.35] text-acao-claro-2"
        >
          {numero.dica}
        </span>
      )}
    </div>
  );
}

export function NumerosDeHoje({
  numeros,
  dica,
  aoMudarDica,
}: {
  numeros: readonly NumeroDeHoje[];
  dica: IdNumero | null;
  aoMudarDica: (dica: IdNumero | null) => void;
}) {
  return (
    <section aria-label="Números de hoje" className="grid grid-cols-2 gap-2.5 tablet:grid-cols-4 tablet:gap-3.5">
      {numeros.map((n) => (
        <CartaoNumero
          key={n.id}
          numero={n}
          aberta={dica === n.id}
          aoAlternar={() => aoMudarDica(dica === n.id ? null : n.id)}
        />
      ))}
    </section>
  );
}
