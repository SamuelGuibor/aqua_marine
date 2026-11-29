"use client";

import clsx from "clsx";

import { EFEITO_TOQUE } from "@/components/base/estilos";
import { BarraDividida } from "@/components/graficos/BarraDividida";
import { BarrasHorizontais } from "@/components/graficos/BarrasHorizontais";
import type { Desempenho } from "@/lib/dominio/desempenho";
import type { SetorId } from "@/lib/dominio/tablets";
import { formatarNumero, plural } from "@/lib/formatar";
import { fundoDaPausa, type TomPausa } from "@/lib/graficos/cores";
import { cores } from "@/lib/tema/tokens";

import type { AbaComposicao } from "./filtros";
import { blocosDeEficiencia, type CorParte, linhasDeMedida, linhasDeOperadora, linhasDeSetor } from "./textos";
import { COR_DO_SETOR } from "./Topo";

// "Composição" e "Eficiência e tempo" do RH · Desempenho (SCRUM-72). Composição: três grupos de barras horizontais
// (Medidas, Operadoras, Setores), cada barra proporcional ao maior do próprio grupo; no celular viram abas (um grupo
// por vez, `?aba=`), que são a mesma marcação com os outros dois grupos escondidos por CSS. Eficiência: seis barras
// divididas. Os filtros só esmaecem (medida, operadora, setor); os números não mudam.

const ABAS: { id: AbaComposicao; texto: string }[] = [
  { id: "med", texto: "Medidas" },
  { id: "ops", texto: "Operadoras" },
  { id: "set", texto: "Setores" },
];

function Grupo({
  id,
  titulo,
  total,
  ativa,
  children,
  className,
}: {
  id: AbaComposicao;
  titulo: string;
  total: string;
  ativa: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      id={`composicao-${id}`}
      role="tabpanel"
      aria-labelledby={`composicao-aba-${id}`}
      data-grupo={id}
      className={clsx("min-w-0 flex-col gap-2.5", ativa ? "flex" : "hidden tablet:flex", className)}
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-14 font-bold uppercase tracking-[.08em] text-texto-apoio">{titulo}</span>
        <span className="text-14 text-texto-apoio">{total}</span>
      </span>
      {children}
    </div>
  );
}

export function Composicao({
  dados,
  medida,
  operadora,
  setor,
  aba,
  aoMudarAba,
  className,
}: {
  dados: Desempenho;
  medida: number | null;
  operadora: string | null;
  setor: SetorId | null;
  aba: AbaComposicao;
  aoMudarAba: (a: AbaComposicao) => void;
  className?: string;
}) {
  const medidas = linhasDeMedida(dados);
  const operadoras = linhasDeOperadora(dados);
  const setores = linhasDeSetor(dados);
  const cor = cores.texto["barra-neutra"];
  return (
    <section aria-labelledby="desempenho-composicao" className={clsx("flex min-w-0 flex-col gap-4 rounded-16 border border-borda bg-cartao p-4 tablet:p-5", className)} data-bloco="composicao">
      <h2 id="desempenho-composicao" className="text-20 font-bold">
        Composição
      </h2>
      <div role="tablist" aria-label="Grupos da composição" className="flex gap-1 rounded-12 border border-borda-controle bg-fundo p-1 tablet:hidden">
        {ABAS.map((a) => (
          <button
            key={a.id}
            id={`composicao-aba-${a.id}`}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            aria-controls={`composicao-${a.id}`}
            onClick={() => aoMudarAba(a.id)}
            className={clsx(
              "inline-flex h-[48px] flex-1 items-center justify-center rounded-9 text-15",
              aba === a.id ? "bg-acao font-bold text-texto-branco" : "font-semibold text-texto-2",
              EFEITO_TOQUE,
            )}
          >
            {a.texto}
          </button>
        ))}
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-5 tablet:grid-cols-2 tablet:gap-x-6 pc:grid-cols-1">
        <Grupo id="med" titulo="MEDIDAS" total={plural(dados.composicao.totalMedidas, "placa")} ativa={aba === "med"}>
          <Barras
            rotulo="Composição por medida"
            ativa={medida === null ? null : String(medida)}
            linhas={medidas.map((m) => ({ ...m, cor }))}
          />
        </Grupo>
        <Grupo id="ops" titulo="OPERADORAS" total={plural(dados.composicao.totalMontadas, "montada")} ativa={aba === "ops"}>
          {operadoras.length ? (
            <Barras rotulo="Composição por operadora" ativa={operadora} linhas={operadoras.map((o) => ({ ...o, cor: COR_DO_SETOR.mon }))} />
          ) : (
            <Barras rotulo="Composição por operadora" ativa={null} linhas={[{ id: "-", nome: "—", valor: 0, texto: "—", extra: "", rotulo: "Sem operadora no período" }]} />
          )}
        </Grupo>
        <Grupo
          id="set"
          titulo="SETORES"
          total={`${formatarNumero(dados.composicao.areaTotal, 1)} m²`}
          ativa={aba === "set"}
          className="tablet:col-span-2 pc:col-span-1"
        >
          <Barras
            rotulo="Composição por setor"
            ativa={setor}
            setores
            linhas={setores.map((s) => ({ ...s, cor: COR_DO_SETOR[s.setorId], marca: true }))}
          />
        </Grupo>
      </div>
    </section>
  );
}

/** As barras do grupo; com filtro, a linha escolhida fica marcada e as outras esmaecidas (os números não mudam). */
function Barras({
  rotulo,
  linhas,
  ativa,
  setores,
}: {
  rotulo: string;
  linhas: Parameters<typeof BarrasHorizontais>[0]["linhas"];
  ativa: string | null;
  setores?: boolean;
}) {
  return (
    <div
      className={clsx(
        "min-w-0",
        setores && "[&>div>div]:grid-cols-[104px_minmax(0,1fr)_48px_78px] tablet:[&>div>div]:grid-cols-[112px_minmax(0,1fr)_56px_92px]",
      )}
    >
      <BarrasHorizontais rotulo={rotulo} linhas={linhas} selecionada={ativa} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Eficiência e tempo
// ---------------------------------------------------------------------------

const COR_PARTE: Record<Exclude<CorParte, `pausa:${string}`>, string> = {
  boa: cores.boa.DEFAULT,
  perda: cores.perda.linha,
  acao: cores.acao.selecao,
  atencao: cores.atencao.DEFAULT,
  neutra: cores.texto["barra-neutra"],
  apoio: cores.texto.apoio,
};

const corCss = (c: CorParte) => (c.startsWith("pausa:") ? fundoDaPausa(c.slice(6) as TomPausa) : COR_PARTE[c as keyof typeof COR_PARTE]);

const TOM_NUMERO = { boa: "text-boa-claro", atencao: "text-atencao-claro", neutro: "text-texto" } as const;

export function EficienciaTempo({ dados, className }: { dados: Desempenho; className?: string }) {
  const blocos = blocosDeEficiencia(dados);
  return (
    <section aria-labelledby="desempenho-eficiencia" className={clsx("flex min-w-0 flex-col gap-4 rounded-16 border border-borda bg-cartao p-4 tablet:p-5", className)} data-bloco="eficiencia">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="desempenho-eficiencia" className="text-20 font-bold">
          Eficiência e tempo
        </h2>
        <span className="flex flex-wrap gap-x-4 text-15 text-texto-apoio">
          <span>
            ciclos <b className="text-texto">{formatarNumero(dados.eficiencia.ciclos)}</b>
          </span>
          <span>
            <b className="text-texto">{dados.eficiencia.placasPorHora === null ? "—" : formatarNumero(dados.eficiencia.placasPorHora)}</b> placas por hora
          </span>
        </span>
      </div>
      <div className="grid min-w-0 grid-cols-2 gap-x-4 gap-y-5 pc:grid-cols-3 pc:gap-x-6">
        {blocos.map((b) => (
          <div key={b.id} className="flex min-w-0 flex-col gap-2" data-eficiencia={b.id}>
            <span className="text-14 font-bold uppercase tracking-[.06em] text-texto-apoio">{b.rotulo}</span>
            <span className="flex flex-wrap items-baseline gap-x-2">
              <b className={clsx("font-cond text-28 font-extrabold leading-none tablet:text-36", TOM_NUMERO[b.tom])}>{b.numero}</b>
              {b.apoio && <span className="text-14 text-texto-apoio">{b.apoio}</span>}
            </span>
            <BarraDividida
              rotulo={b.descricao}
              partes={b.partes.map((p) => ({ valor: p.valor, cor: corCss(p.cor), rotulo: p.rotulo, texto: p.texto }))}
              className="[&_b]:text-16 tablet:[&_b]:text-18"
            />
          </div>
        ))}
      </div>
    </section>
  );
}
