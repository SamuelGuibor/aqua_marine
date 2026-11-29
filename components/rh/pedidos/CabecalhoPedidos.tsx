"use client";

import clsx from "clsx";
import { useId, useMemo } from "react";

import { Botao, ChipFiltro, Esqueleto, Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { MenuMais } from "@/components/sobreposicao/MenuMais";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import { formatarMedida } from "@/lib/formatar";

import { IconeRH } from "../IconeRH";
import { ItensDoMenuRH } from "../MenuRH";
import type { FiltroMedida } from "./contas";

// Cabeçalho de Pedidos e estoque (SCRUM-74): título, chip do último dado, filtro MEDIDA, "+ Nova OP" e "⋯ Ações de
// estoque". Do tablet para cima: segmentos à vista (40/44; rola de lado no tablet), botão de 48 e menu "⋯". No
// celular: "Filtros" (48) abre a folha de baixo, a medida ativa vira o chip "3 m ✕", "Nova OP" vira o botão
// flutuante e as ações de estoque vão para o menu "⋯" do topo do RH.

export type OpcaoMedida = { valor: FiltroMedida; texto: string; longo: string };

export type CabecalhoPedidosProps = {
  /** "ter 10/11 · 09:45"; `null` enquanto carrega. */
  chip: string | null;
  opcoes: readonly OpcaoMedida[];
  filtro: FiltroMedida;
  aoMudarFiltro?: (f: FiltroMedida) => void;
  folhaAberta: boolean;
  aoMudarFolha: (aberta: boolean) => void;
  aoNovaOP: () => void;
  aoDefinirMinimos: () => void;
  aoAjustar: () => void;
};

export function opcoesDoFiltro(medidas: readonly { comprimentoM: number }[]): OpcaoMedida[] {
  return [
    { valor: null, texto: "Todas", longo: "Todas as medidas" },
    ...medidas.map((m) => ({
      valor: m.comprimentoM,
      texto: formatarMedida(m.comprimentoM, "curta"),
      longo: formatarMedida(m.comprimentoM, "longa"),
    })),
  ];
}

function Segmentos({ opcoes, filtro, aoMudarFiltro }: Pick<CabecalhoPedidosProps, "opcoes" | "filtro" | "aoMudarFiltro">) {
  const id = useId();
  return (
    <div className="hidden min-w-0 max-w-full items-center gap-2.5 tablet:flex" role="group" aria-labelledby={id}>
      <span id={id} className="text-14 font-bold tracking-[.08em] text-texto-apoio">
        MEDIDA
      </span>
      <div className="flex min-w-0 gap-1 overflow-x-auto rounded-12 border border-borda bg-cartao p-1 [scrollbar-width:none] pc:overflow-visible">
        {opcoes.map((o) => {
          const ativa = o.valor === filtro;
          return (
            <button
              key={o.texto}
              type="button"
              aria-pressed={ativa}
              title={o.longo}
              onClick={() => aoMudarFiltro?.(o.valor)}
              className={clsx(
                "h-toque inline-flex min-w-[52px] flex-none items-center justify-center whitespace-nowrap rounded-9 px-3.5 text-15 font-bold",
                ativa ? "bg-acao text-texto-branco" : "text-texto-2 hover:bg-cartao-selecionado",
                EFEITO_TOQUE,
              )}
            >
              {o.texto}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FolhaDeFiltros({ opcoes, filtro, aoMudarFiltro, folhaAberta, aoMudarFolha }: CabecalhoPedidosProps) {
  return (
    <Sobreposicao
      aberta={folhaAberta}
      aoFechar={() => aoMudarFolha(false)}
      titulo="Filtros"
      forma="folha"
      rodape={
        <Botao variante="primario" altura={52} onClick={() => aoMudarFolha(false)}>
          Ver resultado
        </Botao>
      }
      classeCorpo="flex flex-col gap-3"
    >
      <span className="text-14 font-bold tracking-[.08em] text-texto-apoio">MEDIDA</span>
      <div className="flex flex-col gap-1.5" role="group" aria-label="Medida">
        {opcoes.map((o) => {
          const ativa = o.valor === filtro;
          return (
            <button
              key={o.texto}
              type="button"
              aria-pressed={ativa}
              onClick={() => aoMudarFiltro?.(o.valor)}
              className={clsx(
                "flex min-h-[48px] items-center justify-between rounded-12 border px-3.5 text-left text-16 font-semibold",
                ativa ? "border-acao-selecao bg-cartao-selecionado" : "border-borda bg-fundo",
                EFEITO_TOQUE,
              )}
            >
              <span>{o.longo}</span>
              <Icone nome="check" className={clsx("text-acao-claro", !ativa && "invisible")} />
            </button>
          );
        })}
      </div>
    </Sobreposicao>
  );
}

export function CabecalhoPedidos(props: CabecalhoPedidosProps) {
  const { chip, filtro, aoMudarFiltro, aoMudarFolha, aoNovaOP, aoDefinirMinimos, aoAjustar } = props;
  const acoes = useMemo(
    () => [
      { rotulo: "Definir mínimos", aoTocar: aoDefinirMinimos },
      { rotulo: "Ajustar estoque", aoTocar: aoAjustar },
    ],
    [aoDefinirMinimos, aoAjustar],
  );
  return (
    <div
      data-cabecalho-pedidos=""
      className={clsx(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 [grid-template-areas:'t_f'_'s_s']",
        "tablet:flex tablet:flex-wrap tablet:items-end tablet:justify-between tablet:gap-x-6 tablet:gap-y-3",
      )}
    >
      <ItensDoMenuRH itens={acoes} />
      <div className="contents tablet:block tablet:min-w-0">
        <h1 className="font-cond text-28 font-extrabold leading-none [grid-area:t] tablet:text-44">Pedidos e estoque</h1>
        <div className="flex flex-wrap items-center gap-2 text-14 [grid-area:s] tablet:mt-2 tablet:text-15">
          {chip ? (
            <span data-chip-dado="" className="rounded-8 bg-cartao-selecionado px-2.5 py-[3px] font-bold text-acao-claro-2">
              {chip}
            </span>
          ) : (
            <Esqueleto className="h-6 w-40" rotulo="Carregando a hora do último dado" />
          )}
        </div>
      </div>
      <div className="hidden min-w-0 max-w-full flex-wrap items-center gap-3 tablet:flex">
        <Segmentos {...props} />
        <Botao variante="primario" altura={48} icone="mais" onClick={aoNovaOP}>
          Nova OP
        </Botao>
        <MenuMais rotulo="Ações de estoque" itens={acoes} className="rounded-12 border border-borda-controle bg-cartao" />
      </div>
      <div className="flex items-center gap-2 justify-self-end [grid-area:f] tablet:hidden">
        {filtro !== null && (
          <ChipFiltro rotulo={formatarMedida(filtro, "curta")} aoTirar={() => aoMudarFiltro?.(null)} className="h-[48px]" />
        )}
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => aoMudarFolha(true)}
          className={clsx(
            "inline-flex h-[48px] items-center gap-2 rounded-12 border border-borda-controle bg-cartao px-4 text-16 font-semibold",
            EFEITO_TOQUE,
          )}
        >
          <IconeRH nome="filtros" />
          Filtros
        </button>
      </div>
      <button
        type="button"
        onClick={aoNovaOP}
        data-fab=""
        className={clsx(
          "fixed bottom-[84px] right-4 z-20 inline-flex h-14 items-center gap-2 rounded-full bg-acao px-5 text-17 font-bold text-texto-branco shadow-[0_12px_28px_rgba(0,0,0,.45)] tablet:hidden",
          EFEITO_TOQUE,
        )}
      >
        <Icone nome="mais" tamanho={22} traco={2.5} />
        Nova OP
      </button>
      <FolhaDeFiltros {...props} />
    </div>
  );
}
