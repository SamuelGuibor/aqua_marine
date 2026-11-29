"use client";

import clsx from "clsx";
import { useId } from "react";

import { EFEITO_TOQUE } from "@/components/base/estilos";
import { BarrasPorDia } from "@/components/graficos/BarrasPorDia";
import { ColunaNivel, LegendaNivel } from "@/components/graficos/ColunaNivel";
import { cores } from "@/lib/tema/tokens";

import { IconeRH, type NomeIconeRH } from "../IconeRH";
import { type DadosDaTela, type FiltroMedida, graficoPorDia, type IdNumeroPedidos, niveisDoEstoque, type NumeroDoTopo } from "./contas";

// Blocos de leitura do estoque (SCRUM-74): números do topo (4 em linha do tablet para cima, 2 × 2 no celular, "i"
// com a dica dentro do cartão, uma por vez), "Estoque por medida" (colunas de nível; barras horizontais no celular;
// tocar filtra) e "Pacotes por dia" (sempre o total; hoje listrado; linha da média).

const ICONE: Record<IdNumeroPedidos, NomeIconeRH> = {
  disponivel: "pedidos",
  reservado: "bandeja",
  hoje: "aprovacao",
  expedido: "exportar",
};

export const CLASSE_BLOCO = "flex min-w-0 flex-col gap-3.5 rounded-16 border border-borda bg-cartao p-4 tablet:p-5";

function CartaoNumero({ numero, aberta, aoAlternar }: { numero: NumeroDoTopo; aberta: boolean; aoAlternar: () => void }) {
  const idDica = useId();
  return (
    <div
      data-numero={numero.id}
      className="flex min-w-0 flex-col gap-1.5 rounded-14 border border-borda bg-cartao px-3 pb-3.5 pt-3 tablet:px-4 tablet:pb-4 tablet:pt-3.5"
    >
      <span className="flex min-h-9 items-start gap-1.5 text-14 font-semibold text-texto-2 tablet:min-h-10 tablet:items-center tablet:gap-2 tablet:text-15">
        <IconeRH nome={ICONE[numero.id]} className="mt-0.5 text-texto-apoio tablet:mt-0" />
        <span className="min-w-0">{numero.rotulo}</span>
        <button
          type="button"
          onClick={aoAlternar}
          title={numero.dica}
          aria-label={`${numero.rotulo}, como é calculado`}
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
        <span className="text-16 font-semibold text-texto-apoio">{numero.unidade}</span>
      </span>
      {numero.barra !== null && (
        <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-fundo-trilho">
          <i className="block h-full rounded-full" style={{ width: `${numero.barra}%`, background: cores.setor.tes.DEFAULT }} />
        </span>
      )}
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

export function NumerosDoTopo({
  numeros,
  dica,
  aoMudarDica,
  className,
}: {
  numeros: readonly NumeroDoTopo[];
  dica: IdNumeroPedidos | null;
  aoMudarDica: (d: IdNumeroPedidos | null) => void;
  className?: string;
}) {
  return (
    <section aria-label="Números do estoque" className={clsx("grid grid-cols-2 gap-2.5 tablet:grid-cols-4 tablet:gap-3.5", className)}>
      {numeros.map((n) => (
        <CartaoNumero key={n.id} numero={n} aberta={dica === n.id} aoAlternar={() => aoMudarDica(dica === n.id ? null : n.id)} />
      ))}
    </section>
  );
}

export function EstoquePorMedida({
  dados,
  filtro,
  aoMudarFiltro,
  className,
}: {
  dados: Pick<DadosDaTela, "medidas">;
  filtro: FiltroMedida;
  aoMudarFiltro?: (f: FiltroMedida) => void;
  className?: string;
}) {
  const selecionada = filtro === null ? null : String(filtro);
  return (
    <section aria-labelledby="rh-pedidos-estoque" data-bloco="estoque" className={clsx(CLASSE_BLOCO, className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <h2 id="rh-pedidos-estoque" className="text-20 font-bold">
          Estoque por medida
        </h2>
        <LegendaNivel />
      </div>
      <ColunaNivel
        itens={niveisDoEstoque(dados)}
        rotulo="Estoque por medida, em pacotes. Tocar numa medida filtra a tela."
        unidade="pacotes"
        selecionada={selecionada}
        esmaecerOutras
        aoTocar={(id) => aoMudarFiltro?.(id === selecionada ? null : Number(id))}
      />
    </section>
  );
}

export function PacotesPorDia({ dados, className }: { dados: DadosDaTela; className?: string }) {
  const g = graficoPorDia(dados);
  return (
    <section aria-labelledby="rh-pedidos-dia" data-bloco="dia" className={clsx(CLASSE_BLOCO, className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="rh-pedidos-dia" className="text-20 font-bold">
          Pacotes por dia
        </h2>
        <span className="text-14 text-texto-apoio" data-nota="dia">
          {g.nota}
        </span>
      </div>
      <BarrasPorDia
        rotulo="Pacotes finalizados por dia"
        porte="pedidos"
        unidade="pacotes"
        dias={g.dias}
        linhas={g.linhas}
        cor={cores.setor.tes.DEFAULT}
      />
    </section>
  );
}
