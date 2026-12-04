"use client";

import clsx from "clsx";
import { useState } from "react";

import { CampoBusca, Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { BarraProgresso } from "@/components/graficos/BarraProgresso";
import type { OPDoPedido } from "@/lib/consultas/pedidos";
import { atendidosDaOP, progressoDaOP } from "@/lib/dominio/ordens";
import { formatarDataCompleta, formatarMedida, formatarNumero } from "@/lib/formatar";

import { CLASSE_BLOCO } from "./BlocosEstoque";
import {
  type AbaOP,
  CHIP_ESTADO,
  CONCLUIDAS_VISIVEIS,
  type DadosDaTela,
  ESTADOS_OP,
  ESTADOS_FINAIS,
  type EstadoVisivel,
  estadoVisivel,
  type FiltroMedida,
  opsPorEstado,
  TITULO_ESTADO,
  VAZIO_ESTADO,
} from "./contas";

// Bloco "Ordens de produção" (SCRUM-75). No PC (≥ 1200) quadro de 4 colunas por estado com contagem; abaixo, abas
// "Abertas", "Em produção", "Concluídas", "Entregues" (concluída com tudo expedido) e "Todas" (inicial) com contagem e a lista (2 colunas no tablet, 1 no
// celular). Os dois arranjos ficam no DOM e o CSS mostra um. As contagens contam o total por estado: não mudam com a
// busca nem com o filtro de medida. O card inteiro é um botão que abre a OP (`?op=`).

export const TOM_ESTADO: Record<EstadoVisivel, string> = {
  aberta: "bg-azulejo-botao text-texto-2",
  em_producao: "bg-cartao-selecionado text-acao-claro-2",
  concluida: "bg-boa-fundo text-boa-claro",
  entregue: "bg-boa text-texto-branco",
};

export function ChipEstadoOP({ estado, className }: { estado: EstadoVisivel; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-14 font-bold", TOM_ESTADO[estado], className)}>
      {CHIP_ESTADO[estado]}
    </span>
  );
}

function CardOP({ op, medida, aoAbrir }: { op: OPDoPedido; medida: number | null; aoAbrir: (op: OPDoPedido) => void }) {
  const atendidos = atendidosDaOP(op);
  const estado = estadoVisivel(op);
  return (
    <button
      type="button"
      data-op={op.codigo}
      onClick={() => aoAbrir(op)}
      aria-label={`${op.codigo}, ${CHIP_ESTADO[estado]}, ${op.cliente ?? "Sem cliente"}, pacotes ${atendidos} de ${op.pedidos}`}
      className={clsx(
        "flex w-full min-w-0 flex-col gap-2 rounded-14 border border-borda bg-fundo p-[14px] text-left hover:bg-cartao-hover",
        EFEITO_TOQUE,
      )}
    >
      <span className="flex w-full flex-wrap items-center justify-between gap-2">
        <b className="font-cond text-22 font-extrabold leading-none">{op.codigo}</b>
        <ChipEstadoOP estado={estado} />
      </span>
      <span className="w-full truncate text-15 text-texto-2">{op.cliente ?? "Sem cliente"}</span>
      <span className="flex flex-wrap gap-1.5">
        {medida !== null && (
          <span className="inline-flex items-center rounded-full bg-azulejo-botao px-2.5 py-0.5 text-14 font-bold text-texto-2">
            {formatarMedida(medida, "longa")}
          </span>
        )}
        {op.dataEntrega && (
          <span className="inline-flex items-center gap-1 rounded-full bg-azulejo-botao px-2.5 py-0.5 text-14 font-bold text-texto-2">
            <Icone nome="calendario" tamanho={15} />
            {formatarDataCompleta(op.dataEntrega)}
          </span>
        )}
      </span>
      <span className="flex w-full items-baseline justify-between gap-2 text-14 text-texto-apoio">
        <span>pacotes</span>
        <span>
          <b className="text-16 text-texto">{formatarNumero(atendidos)}</b> / {formatarNumero(op.pedidos)}
        </span>
      </span>
      <BarraProgresso pct={progressoDaOP(op)} cor="bg-boa" altura={6} rotulo={`${atendidos} de ${op.pedidos} pacotes atendidos`} />
    </button>
  );
}

function Vazio({ texto }: { texto: string }) {
  return (
    <div className="flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-14 border border-dashed border-borda-controle px-3 py-4 text-center text-15 text-texto-apoio">
      <Icone nome="pacote" tamanho={22} />
      {texto}
    </div>
  );
}

export type OrdensDeProducaoProps = {
  dados: Pick<DadosDaTela, "ops" | "medidas" | "contagens">;
  filtro: FiltroMedida;
  aoAbrir: (op: OPDoPedido) => void;
  buscaInicial?: string;
  abaInicial?: AbaOP;
  className?: string;
};

export function OrdensDeProducao({ dados, filtro, aoAbrir, buscaInicial = "", abaInicial = "todas", className }: OrdensDeProducaoProps) {
  const [busca, setBusca] = useState(buscaInicial);
  const [aba, setAba] = useState<AbaOP>(abaInicial);
  const [todasFinais, setTodasFinais] = useState<Partial<Record<EstadoVisivel, boolean>>>({});
  const porEstado = opsPorEstado(dados, { busca, filtro });
  const filtrando = busca.trim() !== "" || filtro !== null;
  const metros = (id: number) => dados.medidas.find((m) => m.id === id)?.comprimentoM ?? null;
  const total = ESTADOS_OP.reduce((s, e) => s + dados.contagens[e], 0);
  const vazio = (e: AbaOP) => (filtrando ? "nenhuma OP encontrada" : VAZIO_ESTADO[e]);

  const lista = (e: EstadoVisivel) => {
    const ops = porEstado[e];
    return ESTADOS_FINAIS.includes(e) && !todasFinais[e] ? ops.slice(0, CONCLUIDAS_VISIVEIS) : ops;
  };
  const botaoVerTodas = (e: EstadoVisivel, comNome: boolean) =>
    porEstado[e].length > CONCLUIDAS_VISIVEIS ? (
      <button
        key={e}
        type="button"
        onClick={() => setTodasFinais((v) => ({ ...v, [e]: !v[e] }))}
        className="h-toque inline-flex items-center justify-center rounded-10 border border-borda-controle px-3.5 text-15 font-semibold hover:bg-cartao-selecionado"
      >
        {todasFinais[e]
          ? `Ver só as ${CONCLUIDAS_VISIVEIS} mais recentes${comNome ? ` (${TITULO_ESTADO[e].toLowerCase()})` : ""}`
          : `Ver todas${comNome ? ` as ${TITULO_ESTADO[e].toLowerCase()}` : ""} (${porEstado[e].length})`}
      </button>
    ) : null;
  const verTodas = (e: EstadoVisivel | "todas") =>
    e === "todas" ? ESTADOS_FINAIS.map((f) => botaoVerTodas(f, true)) : ESTADOS_FINAIS.includes(e) ? botaoVerTodas(e, false) : null;

  const abas: { id: AbaOP; texto: string; n: number }[] = [
    ...ESTADOS_OP.map((e) => ({ id: e as AbaOP, texto: TITULO_ESTADO[e], n: dados.contagens[e] })),
    { id: "todas", texto: "Todas", n: total },
  ];
  const daAba = aba === "todas" ? ESTADOS_OP.flatMap(lista) : lista(aba);

  return (
    <section aria-labelledby="rh-pedidos-op" data-bloco="op" className={clsx(CLASSE_BLOCO, className)}>
      <div className="flex flex-col gap-3 tablet:flex-row tablet:flex-wrap tablet:items-center tablet:justify-between">
        <h2 id="rh-pedidos-op" className="text-20 font-bold">
          Ordens de produção
        </h2>
        <CampoBusca
          rotulo="Buscar OP ou cliente"
          placeholder="OP ou cliente"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="w-full tablet:w-[260px]"
        />
      </div>

      {/* PC: quadro de 4 colunas. */}
      <div data-quadro-op="" className="hidden grid-cols-4 gap-3 pc:grid">
        {ESTADOS_OP.map((e) => (
          <div key={e} data-coluna-op={e} className="flex min-w-0 flex-col gap-2.5">
            <span className="flex items-center justify-between gap-2">
              <ChipEstadoOP estado={e} />
              <b className="text-16 text-texto-2" data-contagem="">
                {dados.contagens[e]}
              </b>
            </span>
            {lista(e).length === 0 ? (
              <Vazio texto={vazio(e)} />
            ) : (
              lista(e).map((op) => <CardOP key={op.id} op={op} medida={metros(op.medidaId)} aoAbrir={aoAbrir} />)
            )}
            {verTodas(e)}
          </div>
        ))}
      </div>

      {/* Tablet e celular: abas + lista. */}
      <div className="flex flex-col gap-3 pc:hidden">
        <div
          role="tablist"
          aria-label="Estado da OP"
          className="grid grid-cols-2 gap-1.5 tablet:flex tablet:gap-1 tablet:overflow-x-auto tablet:rounded-12 tablet:border tablet:border-borda tablet:bg-fundo tablet:p-1 tablet:[scrollbar-width:none]"
        >
          {abas.map((a) => {
            const ativa = a.id === aba;
            return (
              <button
                key={a.id}
                type="button"
                role="tab"
                aria-selected={ativa}
                onClick={() => setAba(a.id)}
                className={clsx(
                  "inline-flex min-h-[48px] flex-none items-center justify-between gap-2 whitespace-nowrap rounded-10 border px-3.5 text-15 font-bold tablet:min-h-[44px] tablet:border-0",
                  ativa ? "border-acao-selecao bg-acao text-texto-branco" : "border-borda bg-fundo text-texto-2 hover:bg-cartao-selecionado",
                  EFEITO_TOQUE,
                )}
              >
                {a.texto}
                <span className={clsx("text-15", ativa ? "text-texto-branco" : "text-texto-apoio")}>{a.n}</span>
              </button>
            );
          })}
        </div>
        {daAba.length === 0 ? (
          <Vazio texto={vazio(aba)} />
        ) : (
          <div role="tabpanel" className="grid grid-cols-1 gap-2.5 tablet:grid-cols-2">
            {daAba.map((op) => (
              <CardOP key={op.id} op={op} medida={metros(op.medidaId)} aoAbrir={aoAbrir} />
            ))}
          </div>
        )}
        {verTodas(aba === "todas" ? "todas" : aba)}
      </div>
    </section>
  );
}
