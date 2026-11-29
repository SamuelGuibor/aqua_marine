"use client";

import clsx from "clsx";
import { useEffect, useId, useRef } from "react";

import { Botao, ChipFiltro, Icone, Pilulas } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import type { PeriodoDesempenho } from "@/lib/dominio/desempenho";
import type { SetorId } from "@/lib/dominio/tablets";
import { formatarMedida } from "@/lib/formatar";

import {
  chipsDosFiltros,
  contarFiltros,
  contarMaisFiltros,
  type FiltrosDesempenho,
  OPCOES_PERIODO,
  OPCOES_SETOR,
  tirarFiltro,
} from "./filtros";

// Cabeçalho do RH · Desempenho (SCRUM-70): título do período e selo; PERÍODO em segmento à direita do título;
// MEDIDA e SETOR numa linha (com quebra no PC, rolando de lado no tablet); "Mais filtros" (selo de contagem) abre a
// caixa de 420 px com OPERADORA e ORIGEM; chips de filtro ativo. No celular os segmentos somem: o botão "Filtros"
// (com o selo do total) abre a folha de baixo com os cinco grupos. Cada toque aplica na hora.

export type CabecalhoDesempenhoProps = {
  titulo: string;
  selo: string | null;
  filtros: FiltrosDesempenho;
  aoMudar: (m: Partial<FiltrosDesempenho>) => void;
  medidas: readonly number[];
  operadoras: readonly string[];
  origens: readonly string[];
  folhaAberta: boolean;
  aoMudarFolha: (aberta: boolean) => void;
  maisAberto: boolean;
  aoMudarMais: (aberto: boolean) => void;
};

type Opcao<T> = { valor: T; texto: string; titulo?: string };

function Segmento<T extends string | number | null>({
  rotulo,
  opcoes,
  valor,
  aoEscolher,
  className,
}: {
  rotulo: string;
  opcoes: readonly Opcao<T>[];
  valor: T;
  aoEscolher: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={rotulo} className={clsx("flex flex-none gap-1 rounded-12 border border-borda-controle bg-fundo p-1", className)}>
      {opcoes.map((o) => {
        const ativa = o.valor === valor;
        return (
          <button
            key={String(o.valor)}
            type="button"
            aria-pressed={ativa}
            title={o.titulo}
            onClick={() => aoEscolher(o.valor)}
            className={clsx(
              "h-toque inline-flex min-w-[52px] flex-none items-center justify-center whitespace-nowrap rounded-9 px-3.5 text-15",
              ativa ? "bg-acao font-bold text-texto-branco" : "font-semibold text-texto-2 hover:bg-azulejo-botao",
              EFEITO_TOQUE,
            )}
          >
            {o.texto}
          </button>
        );
      })}
    </div>
  );
}

const ROTULO = "text-14 font-bold uppercase tracking-[.08em] text-texto-apoio";

export function CabecalhoDesempenho({
  titulo,
  selo,
  filtros,
  aoMudar,
  medidas,
  operadoras,
  origens,
  folhaAberta,
  aoMudarFolha,
  maisAberto,
  aoMudarMais,
}: CabecalhoDesempenhoProps) {
  const idMais = useId();
  const caixa = useRef<HTMLDivElement>(null);
  const opcoesMedida: Opcao<number | null>[] = [
    { valor: null, texto: "Todas" },
    ...medidas.map((m) => ({ valor: m, texto: formatarMedida(m, "curta"), titulo: formatarMedida(m) })),
  ];
  const opcoesOperadora = [{ valor: "", texto: "Todas" }, ...operadoras.map((o) => ({ valor: o, texto: o }))];
  const opcoesOrigem = [{ valor: "", texto: "Todas" }, ...origens.map((o) => ({ valor: o, texto: o }))];
  const maisAtivos = contarMaisFiltros(filtros);
  const todosAtivos = contarFiltros(filtros);
  const chips = chipsDosFiltros(filtros);

  // A caixa de "Mais filtros" fecha com Esc e tocando fora.
  useEffect(() => {
    if (!maisAberto) return;
    const fora = (e: PointerEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) aoMudarMais(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && aoMudarMais(false);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [maisAberto, aoMudarMais]);

  const grupoOperadora = (altura: "toque" | 48) => (
    <Pilulas
      rotulo="Operadora"
      opcoes={opcoesOperadora}
      valor={filtros.operadora ?? ""}
      aoMudar={(v) => aoMudar({ operadora: v || null })}
      altura={altura}
    />
  );
  const grupoOrigem = (altura: "toque" | 48) => (
    <Pilulas rotulo="Origem" opcoes={opcoesOrigem} valor={filtros.origem ?? ""} aoMudar={(v) => aoMudar({ origem: v || null })} altura={altura} />
  );

  return (
    <header className="flex flex-col gap-3 tablet:gap-4" data-cabecalho-desempenho="">
      <div className="flex items-start justify-between gap-x-6 gap-y-3 tablet:flex-wrap tablet:items-end">
        <div className="min-w-0">
          <h1 className="font-cond text-28 font-extrabold leading-none tablet:text-44">{titulo}</h1>
          {selo && (
            <span className="mt-2 inline-flex rounded-8 bg-cartao-selecionado px-2.5 py-[3px] text-14 font-bold text-acao-claro-2 tablet:text-15">
              {selo}
            </span>
          )}
        </div>
        <Segmento
          rotulo="Período"
          opcoes={OPCOES_PERIODO}
          valor={filtros.periodo}
          aoEscolher={(p: PeriodoDesempenho) => aoMudar({ periodo: p })}
          className="hidden max-w-full overflow-x-auto [scrollbar-width:none] tablet:flex"
        />
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => aoMudarFolha(true)}
          aria-label={todosAtivos ? `Filtros, ${todosAtivos} ativos` : "Filtros"}
          className={clsx(
            "inline-flex h-[48px] flex-none items-center gap-2 rounded-12 border border-borda-controle bg-cartao px-4 text-16 font-semibold text-texto tablet:hidden",
            EFEITO_TOQUE,
          )}
        >
          <Icone nome="filtro" tamanho={20} />
          Filtros
          {todosAtivos > 0 && (
            <span aria-hidden="true" className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-acao px-1.5 text-14 font-bold leading-6 text-texto-branco">
              {todosAtivos}
            </span>
          )}
        </button>
      </div>

      <div className="hidden min-w-0 items-center gap-x-5 gap-y-3 overflow-x-auto [scrollbar-width:none] tablet:flex pc:flex-wrap pc:overflow-visible">
        <div className="flex flex-none items-center gap-2.5">
          <span className={ROTULO}>MEDIDA</span>
          <Segmento rotulo="Medida" opcoes={opcoesMedida} valor={filtros.medida} aoEscolher={(m) => aoMudar({ medida: m })} />
        </div>
        <div className="flex flex-none items-center gap-2.5">
          <span className={ROTULO}>SETOR</span>
          <Segmento rotulo="Setor" opcoes={OPCOES_SETOR} valor={filtros.setor} aoEscolher={(s: SetorId | null) => aoMudar({ setor: s })} />
        </div>
        <div ref={caixa} className="relative flex-none pc:ml-auto">
          <Botao
            variante="contorno"
            icone="filtro"
            altura={48}
            aria-expanded={maisAberto}
            aria-controls={maisAberto ? idMais : undefined}
            onClick={() => aoMudarMais(!maisAberto)}
          >
            Mais filtros
            {maisAtivos > 0 && (
              <span className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-acao px-1.5 text-14 font-bold leading-6 text-texto-branco">
                {maisAtivos}
              </span>
            )}
          </Botao>
        </div>
      </div>
      {maisAberto && (
        <div
          id={idMais}
          role="dialog"
          aria-label="Mais filtros"
          // Tocar dentro da caixa não conta como "fora" (ela fica fora do botão, presa à janela).
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed right-6 top-[150px] z-30 hidden w-[420px] max-w-[calc(100vw-48px)] flex-col gap-4 rounded-14 border border-borda-controle bg-cartao p-4 shadow-[0_16px_40px_rgba(0,0,0,.5)] tablet:flex pc:right-10"
        >
          <section className="flex flex-col gap-2">
            <h3 className={ROTULO}>OPERADORA</h3>
            {grupoOperadora("toque")}
          </section>
          <section className="flex flex-col gap-2">
            <h3 className={ROTULO}>ORIGEM</h3>
            {grupoOrigem("toque")}
          </section>
          <Botao variante="primario" altura={48} onClick={() => aoMudarMais(false)} className="self-end">
            Ver resultado
          </Botao>
        </div>
      )}

      {chips.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Filtros ativos" role="group">
          {chips.map((c) => (
            <ChipFiltro
              key={c.chave}
              rotulo={c.rotulo}
              aoTirar={() => aoMudar(tirarFiltro(c.chave))}
              className={clsx("h-[48px] tablet:h-10", c.soCelular && "tablet:hidden")}
            />
          ))}
        </div>
      )}

      <Sobreposicao
        aberta={folhaAberta}
        aoFechar={() => aoMudarFolha(false)}
        titulo="Filtros"
        forma="folha"
        largura={480}
        rodape={
          <Botao variante="primario" altura={52} onClick={() => aoMudarFolha(false)}>
            Ver resultado
          </Botao>
        }
        classeCorpo="flex flex-col gap-5"
      >
        <section className="flex flex-col gap-2.5">
          <h3 className={ROTULO}>PERÍODO</h3>
          <Pilulas
            rotulo="Período"
            opcoes={OPCOES_PERIODO}
            valor={filtros.periodo}
            aoMudar={(v) => aoMudar({ periodo: v as PeriodoDesempenho })}
            altura={48}
          />
        </section>
        <section className="flex flex-col gap-2.5">
          <h3 className={ROTULO}>MEDIDA</h3>
          <Pilulas
            rotulo="Medida"
            opcoes={[{ valor: "", texto: "Todas" }, ...medidas.map((m) => ({ valor: String(m), texto: formatarMedida(m) }))]}
            valor={filtros.medida === null ? "" : String(filtros.medida)}
            aoMudar={(v) => aoMudar({ medida: v ? Number(v) : null })}
            altura={48}
          />
        </section>
        <section className="flex flex-col gap-2.5">
          <h3 className={ROTULO}>SETOR</h3>
          <Pilulas
            rotulo="Setor"
            opcoes={OPCOES_SETOR.map((o) => ({ valor: o.valor ?? "", texto: o.texto, ...(o.valor ? { setor: o.valor } : {}) }))}
            valor={filtros.setor ?? ""}
            aoMudar={(v) => aoMudar({ setor: (v || null) as SetorId | null })}
            altura={48}
          />
        </section>
        <section className="flex flex-col gap-2.5">
          <h3 className={ROTULO}>OPERADORA</h3>
          {grupoOperadora(48)}
        </section>
        <section className="flex flex-col gap-2.5">
          <h3 className={ROTULO}>ORIGEM</h3>
          {grupoOrigem(48)}
        </section>
      </Sobreposicao>
    </header>
  );
}
