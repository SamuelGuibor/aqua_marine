"use client";

import clsx from "clsx";
import type { ReactNode } from "react";
import { useId } from "react";

import { Botao, ChipFiltro, EstadoVazio, Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { BarrasHorizontaisTocaveis } from "@/components/graficos/BarrasHorizontaisTocaveis";
import { TrilhasDoDia } from "@/components/graficos/TrilhasDoDia";
import { COR_SETOR } from "@/lib/graficos/cores";
import { cores } from "@/lib/tema/tokens";

import { IconeRH, type NomeIconeRH } from "../IconeRH";
import type { BarrasPorMotivo, CartaoAgora, IdNumeroPausa, LinhaDoTempo, LinhaRegistro, NumeroPausa } from "./contas";
import { NOME_SETOR } from "./contas";

// Seções da tela RH · Pausas (SCRUM-77): Setores agora, os 4 números, tempo parado por motivo, linha do tempo de
// hoje e o registro. Só desenham: as contas vêm de ./contas e o estado (filtros, dica) de quem chama.

export function CartaoSecao({ titulo, nota, extra, children, className, id }: { titulo: string; nota?: ReactNode; extra?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  const idTitulo = useId();
  return (
    <section aria-labelledby={idTitulo} id={id} className={clsx("flex min-w-0 flex-col gap-3.5 rounded-14 border border-borda bg-cartao p-4 tablet:p-5", className)}>
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 id={idTitulo} className="text-20 font-bold">
          {titulo}
        </h2>
        {extra}
        {nota && <span className="ml-auto text-14 text-texto-apoio">{nota}</span>}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Setores agora
// ---------------------------------------------------------------------------

const TOM_AGORA = {
  rodando: { cartao: "border border-borda bg-cartao", estado: "text-boa-claro" },
  pausado: { cartao: "border border-atencao-borda bg-atencao-fundo-cartao", estado: "text-atencao-claro" },
  alerta: { cartao: "border-2 border-atencao-borda-forte bg-atencao-fundo-cartao", estado: "text-atencao-claro" },
  neutro: { cartao: "border border-borda bg-cartao", estado: "text-texto-apoio" },
} as const;

export function SetoresAgora({ cartoes }: { cartoes: readonly CartaoAgora[] }) {
  return (
    <section aria-labelledby="pausas-agora" className="flex min-w-0 flex-col gap-3">
      <h2 id="pausas-agora" className="text-20 font-bold">
        Setores agora
      </h2>
      <div className="flex flex-col gap-3 tablet:grid tablet:grid-cols-3 tablet:gap-3.5">
        {cartoes.map((c) => {
          const tom = TOM_AGORA[c.tom];
          return (
            <div
              key={c.setorId}
              data-setor-agora={c.setorId}
              data-tom={c.tom}
              className={clsx("flex min-w-0 flex-col gap-1.5 rounded-14 p-4 transition-opacity tablet:p-5", tom.cartao, c.esmaecido && "opacity-40")}
            >
              <span className="inline-flex min-w-0 items-center gap-2 text-15 font-semibold text-texto-2">
                <i aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-3" style={{ background: COR_SETOR[c.setorId] }} />
                <span className="min-w-0 truncate">{c.nome}</span>
              </span>
              <b className={clsx("inline-flex items-center gap-2 font-cond text-20 font-extrabold leading-tight tablet:text-24", tom.estado)}>
                {c.tom === "alerta" && <Icone nome="alerta" tamanho={20} />}
                <span data-estado="">{c.estado}</span>
              </b>
              <span className="text-15 font-semibold text-texto">{c.linha1}</span>
              <span className="text-14 text-texto-apoio" data-linha2="">
                {c.linha2}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Números
// ---------------------------------------------------------------------------

const ICONE: Record<IdNumeroPausa, NomeIconeRH> = { parado: "relogio", paradas: "pausas", avisos: "info", causa: "desempenho" };

function CartaoNumero({ numero, aberta, aoAlternar }: { numero: NumeroPausa; aberta: boolean; aoAlternar: () => void }) {
  const idDica = useId();
  return (
    <div data-numero={numero.id} className="flex min-w-0 flex-col gap-1.5 rounded-14 border border-borda bg-cartao px-3 pb-3.5 pt-3 tablet:px-4 tablet:pb-4 tablet:pt-3.5">
      <span className="flex min-h-9 items-start gap-1.5 text-14 font-semibold text-texto-2 tablet:min-h-10 tablet:items-center tablet:gap-2 tablet:text-15">
        <IconeRH nome={ICONE[numero.id]} className="mt-0.5 text-texto-apoio tablet:mt-0" />
        <span className="min-w-0">{numero.rotulo}</span>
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
      <b
        data-valor=""
        className={clsx("min-w-0 truncate font-cond text-32 font-extrabold leading-none tablet:text-38", numero.tom === "atencao" && "text-atencao-claro")}
        style={numero.cor ? { color: numero.cor } : undefined}
      >
        {numero.valor}
      </b>
      <small data-nota="" className={clsx("text-14", numero.tom === "atencao" ? "font-semibold text-atencao-claro" : "text-texto-apoio")}>
        {numero.nota}
      </small>
      {aberta && (
        <span id={idDica} className="rounded-8 border border-borda-acao bg-acao-fundo-dica px-2.5 py-2 text-14 leading-[1.35] text-acao-claro-2">
          {numero.dica}
        </span>
      )}
    </div>
  );
}

export function NumerosPausas({ numeros, dica, aoMudarDica }: { numeros: readonly NumeroPausa[]; dica: IdNumeroPausa | null; aoMudarDica: (d: IdNumeroPausa | null) => void }) {
  return (
    <section aria-label="Números do período" className="grid grid-cols-2 gap-2.5 tablet:grid-cols-4 tablet:gap-3.5">
      {numeros.map((n) => (
        <CartaoNumero key={n.id} numero={n} aberta={dica === n.id} aoAlternar={() => aoMudarDica(dica === n.id ? null : n.id)} />
      ))}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Tempo parado por motivo
// ---------------------------------------------------------------------------

export function TempoPorMotivo({ barras, motivo, aoMudarMotivo }: { barras: BarrasPorMotivo; motivo: string | null; aoMudarMotivo: (m: string | null) => void }) {
  return (
    <CartaoSecao titulo="Tempo parado por motivo" nota={barras.nota}>
      <BarrasHorizontaisTocaveis
        linhas={barras.linhas}
        rotulo="Tempo parado por motivo"
        arranjo="pausas"
        selecionada={motivo}
        aoTocar={aoMudarMotivo}
        dicaToque="Tocar filtra o registro."
      />
      <div
        data-refeicao=""
        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-12 border border-dashed border-borda-controle px-3 py-2.5 text-14 text-texto-apoio"
      >
        <span className="inline-flex items-center gap-2 text-15 font-semibold text-texto-2">
          <i aria-hidden="true" className="inline-block size-3 rounded-3" style={{ background: cores.pausa.refeicao }} />
          Refeição · planejada
        </span>
        <b className="font-cond text-20 font-extrabold text-texto">{barras.refeicao.tempo}</b>
        <span>{barras.refeicao.pausas}</span>
        <span className="basis-full tablet:ml-auto tablet:basis-auto">não conta como parada</span>
      </div>
    </CartaoSecao>
  );
}

// ---------------------------------------------------------------------------
// Linha do tempo · hoje
// ---------------------------------------------------------------------------

export function LinhaDoTempoHoje({ linha }: { linha: LinhaDoTempo }) {
  return (
    <CartaoSecao titulo="Linha do tempo · hoje" nota={`${linha.inicio} até agora`}>
      <TrilhasDoDia rotulo="Hoje" inicio={linha.inicio} fim={linha.fim} trilhas={linha.trilhas} />
    </CartaoSecao>
  );
}

// ---------------------------------------------------------------------------
// Registro de pausas
// ---------------------------------------------------------------------------

const ICONE_ORIGEM = { pausa: "pausa", alerta: "alerta", usuario: "usuario" } as const;

const GRADE =
  "grid gap-x-3 gap-y-1.5 grid-cols-[minmax(0,1fr)_auto] [grid-template-areas:'s_q'_'m_m'_'o_o'_'a_a'] " +
  "tablet:grid-cols-[110px_minmax(0,1fr)_auto] tablet:[grid-template-areas:'q_s_a'_'q_m_a'_'q_o_a'] " +
  "pc:grid-cols-[130px_180px_minmax(0,1fr)_240px_140px] pc:items-center pc:gap-x-4 pc:[grid-template-areas:'q_s_m_o_a']";

function LinhaDoRegistro({ linha, aoClassificar }: { linha: LinhaRegistro; aoClassificar?: (id: string) => void }) {
  return (
    <li
      data-pausa={linha.id}
      data-sem-motivo={linha.semMotivo ? "" : undefined}
      className={clsx(
        GRADE,
        "rounded-12 border px-3.5 py-3 pc:min-h-16 pc:py-2.5",
        linha.semMotivo ? "border-atencao-borda bg-atencao-fundo-linha" : "border-borda bg-fundo",
      )}
    >
      <span className="flex flex-col text-right [grid-area:q] tablet:text-left">
        <b className="text-16 font-bold tabular-nums">{linha.quando}</b>
        {linha.duracao && <span className="text-14 text-texto-apoio">{linha.duracao}</span>}
      </span>
      <span className="inline-flex min-w-0 items-center gap-2 text-15 font-semibold [grid-area:s]">
        <i aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-3" style={{ background: COR_SETOR[linha.setorId] }} />
        <span className="min-w-0 truncate">{NOME_SETOR[linha.setorId]}</span>
      </span>
      <span className="flex min-w-0 flex-col [grid-area:m]">
        <span className={clsx("text-16 font-semibold", linha.semMotivo ? "text-atencao-claro" : linha.planejada ? "text-texto-apoio" : "text-texto")}>
          {linha.motivo}
        </span>
        {linha.descricoes.map((d) => (
          <span key={d} className="text-14 text-texto-apoio">
            {d}
          </span>
        ))}
      </span>
      <span className={clsx("inline-flex min-w-0 items-center gap-1.5 text-14 [grid-area:o]", linha.origem.atencao ? "font-semibold text-atencao-claro" : "text-texto-apoio")}>
        <Icone nome={ICONE_ORIGEM[linha.origem.icone]} tamanho={16} className="shrink-0" />
        <span className="min-w-0">{linha.origem.texto}</span>
      </span>
      <span className="flex items-center [grid-area:a] tablet:justify-end">
        {linha.emAndamento ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-atencao-borda px-2.5 py-1 text-14 font-semibold text-atencao-claro">
            <span aria-hidden="true" className="pulso-ao-vivo size-2 rounded-full bg-atencao" />
            em andamento
          </span>
        ) : linha.semMotivo ? (
          <Botao
            variante="atencao"
            altura="toque"
            aria-haspopup="dialog"
            onClick={() => aoClassificar?.(linha.id)}
            className="w-full min-h-[48px] tablet:w-auto tablet:min-h-[44px]"
            data-classificar=""
          >
            Classificar
          </Botao>
        ) : (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={`Trocar motivo: ${linha.motivo}, ${linha.quando}`}
            onClick={() => aoClassificar?.(linha.id)}
            data-trocar=""
            className={clsx("h-toque inline-flex items-center rounded-10 px-2 text-14 font-semibold text-acao-claro hover:underline", EFEITO_TOQUE)}
          >
            Trocar motivo
          </button>
        )}
      </span>
    </li>
  );
}

export function RegistroPausas({
  linhas,
  nota,
  chipMotivo,
  aoTirarMotivo,
  aoClassificar,
}: {
  linhas: readonly LinhaRegistro[];
  nota: string;
  chipMotivo: string | null;
  aoTirarMotivo: () => void;
  aoClassificar?: (id: string) => void;
}) {
  return (
    <CartaoSecao
      titulo="Registro de pausas"
      nota={nota}
      id="registro-de-pausas"
      extra={chipMotivo ? <ChipFiltro rotulo={chipMotivo} aoTirar={aoTirarMotivo} /> : undefined}
    >
      {linhas.length === 0 ? (
        <EstadoVazio icone="pausa" texto="Nenhuma pausa com este filtro" />
      ) : (
        <>
          <div aria-hidden="true" className={clsx(GRADE, "hidden px-3.5 text-14 font-bold tracking-[.08em] text-texto-apoio pc:grid")}>
            <span className="[grid-area:q]">QUANDO</span>
            <span className="[grid-area:s]">SETOR</span>
            <span className="[grid-area:m]">MOTIVO</span>
            <span className="[grid-area:o]">COMO FOI REGISTRADA</span>
            <span className="[grid-area:a]" />
          </div>
          <ul className="flex flex-col gap-2">
            {linhas.map((l) => (
              <LinhaDoRegistro key={l.id} linha={l} aoClassificar={aoClassificar} />
            ))}
          </ul>
        </>
      )}
    </CartaoSecao>
  );
}
