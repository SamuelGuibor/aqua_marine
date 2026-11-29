"use client";

import clsx from "clsx";
import { useId, useMemo } from "react";

import { Botao, ChipFiltro, Esqueleto, Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { ItensDoMenuRH } from "@/components/rh/MenuRH";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import type { DadosPausasRH } from "@/lib/consultas/pausas-rh";
import type { SetorId } from "@/lib/dominio/tablets";

import { IconeRH } from "../IconeRH";
import { type FiltrosPausas, NOME_CURTO, NOME_SETOR, type OpcaoPeriodo, opcoesDePeriodo, type Periodo, SETORES, seloDoDia, textoDoPeriodo } from "./contas";

// Cabeçalho de RH · Pausas (SCRUM-77): título, selo "ter 10/11 · 09:49" e o texto do período; do tablet para cima
// os filtros PERÍODO e SETOR em segmentos (40/44 px, rolam de lado no tablet) e o botão "Motivos e regras" (48);
// no celular o botão "Filtros" (48) abre a folha de baixo e o filtro ativo vira o chip "Ontem · Montagem ×";
// "Motivos e regras" vai para o menu "⋯" da barra do RH.

export type CabecalhoPausasProps = {
  dados: DadosPausasRH | null;
  agoraMs: number;
  filtros: FiltrosPausas;
  aoMudarFiltros: (f: { periodo?: Periodo; setor?: SetorId | null }) => void;
  aoAbrirMotivos: () => void;
  folhaAberta: boolean;
  aoMudarFolha: (aberta: boolean) => void;
};

const PERIODOS_PADRAO: OpcaoPeriodo[] = [
  { valor: "hoje", texto: "Hoje", longo: "Hoje" },
  { valor: "ontem", texto: "Ontem", longo: "Ontem" },
  { valor: "mes", texto: "Mês", longo: "Mês até agora" },
];

type Opcao<T> = { valor: T; texto: string; longo: string };

function Segmentos<T extends string | null>({ rotulo, opcoes, valor, aoMudar }: { rotulo: string; opcoes: readonly Opcao<T>[]; valor: T; aoMudar: (v: T) => void }) {
  const id = useId();
  return (
    <div className="flex min-w-0 max-w-full items-center gap-2.5" role="group" aria-labelledby={id}>
      <span id={id} className="text-14 font-bold tracking-[.08em] text-texto-apoio">
        {rotulo.toUpperCase()}
      </span>
      <div className="flex min-w-0 gap-1 overflow-x-auto rounded-12 border border-borda bg-cartao p-1 [scrollbar-width:none] pc:overflow-visible">
        {opcoes.map((o) => {
          const ativa = o.valor === valor;
          return (
            <button
              key={o.texto}
              type="button"
              aria-pressed={ativa}
              title={o.longo}
              onClick={() => aoMudar(o.valor)}
              className={clsx(
                "h-toque inline-flex flex-none items-center justify-center whitespace-nowrap rounded-9 px-3.5 text-15 font-bold",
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

function OpcoesDaFolha<T extends string | null>({ rotulo, opcoes, valor, aoMudar }: { rotulo: string; opcoes: readonly Opcao<T>[]; valor: T; aoMudar: (v: T) => void }) {
  return (
    <>
      <span className="text-14 font-bold tracking-[.08em] text-texto-apoio">{rotulo.toUpperCase()}</span>
      <div className="flex flex-col gap-1.5" role="group" aria-label={rotulo}>
        {opcoes.map((o) => {
          const ativa = o.valor === valor;
          return (
            <button
              key={o.texto}
              type="button"
              aria-pressed={ativa}
              onClick={() => aoMudar(o.valor)}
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
    </>
  );
}

const OPCOES_SETOR: Opcao<SetorId | null>[] = [
  { valor: null, texto: "Todos", longo: "Todos os setores" },
  ...SETORES.map((s) => ({ valor: s, texto: NOME_CURTO[s], longo: NOME_SETOR[s] })),
];

export function CabecalhoPausas({ dados, agoraMs, filtros, aoMudarFiltros, aoAbrirMotivos, folhaAberta, aoMudarFolha }: CabecalhoPausasProps) {
  const periodos = dados ? opcoesDePeriodo(dados) : PERIODOS_PADRAO;
  const itensMenu = useMemo(() => [{ rotulo: "Motivos e regras", aoTocar: aoAbrirMotivos }], [aoAbrirMotivos]);
  const ativo = [
    filtros.periodo !== "hoje" ? periodos.find((p) => p.valor === filtros.periodo)?.texto : null,
    filtros.setor ? NOME_CURTO[filtros.setor] : null,
  ].filter(Boolean);

  return (
    <div
      className={clsx(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 [grid-template-areas:'t_f'_'s_s']",
        "tablet:flex tablet:flex-wrap tablet:items-end tablet:justify-between tablet:gap-x-6 tablet:gap-y-3",
      )}
    >
      <ItensDoMenuRH itens={itensMenu} />
      <div className="contents tablet:block tablet:min-w-0">
        <h1 className="font-cond text-28 font-extrabold leading-none [grid-area:t] tablet:text-44">Pausas</h1>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-14 text-texto-apoio [grid-area:s] tablet:mt-2 tablet:gap-x-3.5 tablet:text-15">
          {dados ? (
            <>
              <span className="rounded-8 bg-cartao-selecionado px-2.5 py-[3px] font-bold text-acao-claro-2">{seloDoDia(dados, agoraMs)}</span>
              <span data-periodo-texto="">{textoDoPeriodo(dados, filtros.periodo)}</span>
            </>
          ) : (
            <Esqueleto className="h-6 w-56" rotulo="Carregando o período" />
          )}
        </div>
      </div>
      <div className="hidden min-w-0 max-w-full flex-wrap items-center gap-x-5 gap-y-3 tablet:flex">
        <Segmentos rotulo="Período" opcoes={periodos} valor={filtros.periodo} aoMudar={(periodo) => aoMudarFiltros({ periodo })} />
        <Segmentos rotulo="Setor" opcoes={OPCOES_SETOR} valor={filtros.setor} aoMudar={(setor) => aoMudarFiltros({ setor })} />
        <Botao variante="secundario" altura={48} icone="engrenagem" aria-haspopup="dialog" onClick={aoAbrirMotivos} data-abrir-motivos="">
          Motivos e regras
        </Botao>
      </div>
      <div className="flex items-center gap-2 justify-self-end [grid-area:f] tablet:hidden">
        {ativo.length > 0 && (
          <ChipFiltro
            rotulo={ativo.join(" · ")}
            rotuloTirar="Tirar os filtros (volta para Hoje e todos os setores)"
            aoTirar={() => aoMudarFiltros({ periodo: "hoje", setor: null })}
            className="h-[48px]"
          />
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
        <OpcoesDaFolha rotulo="Período" opcoes={periodos} valor={filtros.periodo} aoMudar={(periodo) => aoMudarFiltros({ periodo })} />
        <OpcoesDaFolha rotulo="Setor" opcoes={OPCOES_SETOR} valor={filtros.setor} aoMudar={(setor) => aoMudarFiltros({ setor })} />
      </Sobreposicao>
    </div>
  );
}
