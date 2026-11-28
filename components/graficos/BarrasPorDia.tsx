import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";

import { formatarNumero } from "@/lib/formatar";
import { fundoParcial } from "@/lib/graficos/cores";
import { maiorValor, posicao, tetoDoEixo } from "@/lib/graficos/escala";
import { cores } from "@/lib/tema/tokens";

// Barras por dia (SCRUM-28) com linha da meta e linha da média. Este arquivo é Server Component:
// a versão só de leitura (Pedidos · pacotes por dia) sai daqui com role="img". A versão com seleção
// de dia (Desempenho · por dia) é BarrasPorDiaTocavel, que usa a mesma grade (GradeBarrasPorDia).
//
// Medidas do protótipo (porte):
// - "desempenho": altura 220 (180 no celular), valor 18 (15), margem direita 84 (70), barra até 72 px.
// - "pedidos":    altura 180 (170 no celular), valor 18 (15), margem direita 84 (58), barra até 56 px.
// A margem direita guarda os rótulos das linhas ("meta 540", "média 627"); o eixo de baixo usa a mesma
// margem, e a LinhaTendencia de mesmo `porte` alinha os pontos com as barras.
// Com linha de meta, a barra fica verde (na meta) ou âmbar (abaixo); o número em cima e o aria-label
// dizem o mesmo em texto. "Hoje" (parcial) sai listrado.

export type PorteBarras = "desempenho" | "pedidos";

export type DiaBarras = {
  id: string;
  /** "03/11". */
  dia: string;
  /** "ter", "hoje". */
  semana?: string;
  valor: number;
  /** Número em cima da barra; padrão `valor` formatado. */
  texto?: string;
  /** Variação sobre o dia anterior em % (▲ 12% / ▼ 19%); null = sem anterior. */
  variacao?: number | null;
  /** Dia ainda em andamento: barra listrada. */
  hoje?: boolean;
  /** aria-label do dia; padrão "03/11 ter: 801 placas, na meta". */
  rotulo?: string;
};

export type LinhaReferencia = {
  tipo: "meta" | "media";
  valor: number;
  /** "meta 540", "média 627". */
  texto: string;
  /** Lado do rótulo em relação à linha. Padrão: meta embaixo, média em cima. */
  lado?: "acima" | "abaixo";
};

export type BarrasPorDiaBase = {
  dias: DiaBarras[];
  linhas?: LinhaReferencia[];
  /** Topo do eixo; padrão tetoDoEixo(maior valor entre barras e linhas): 801 → 900. */
  teto?: number;
  /** Unidade lida no rótulo padrão ("placas", "pacotes"). */
  unidade?: string;
  porte?: PorteBarras;
  /** Cor das barras quando não há linha de meta, valor CSS. Padrão "var(--setor)". */
  cor?: string;
  className?: string;
};

export type BarrasPorDiaProps = BarrasPorDiaBase & {
  /** Descrição do gráfico para leitor de tela; os dias e as linhas entram depois. */
  rotulo: string;
};

export const MEDIDAS_PORTE: Record<PorteBarras, { altura: string; margem: string; barra: string; eixo: string }> = {
  desempenho: {
    altura: "h-[180px] tablet:h-[220px]",
    margem: "right-[70px] tablet:right-[84px]",
    barra: "w-[62%] max-w-[72px] tablet:w-[56%]",
    eixo: "mr-[70px] tablet:mr-[84px]",
  },
  pedidos: {
    altura: "h-[170px] tablet:h-[180px]",
    margem: "right-[58px] tablet:right-[84px]",
    barra: "w-[64%] max-w-[56px] tablet:w-[56%]",
    eixo: "mr-[58px] tablet:mr-[84px]",
  },
};

/** "▲ 12%", "▼ 19%" ou "—". */
export function textoVariacao(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${v >= 0 ? "▲" : "▼"} ${formatarNumero(Math.abs(v))}%`;
}

export type DiaCalculado = DiaBarras & {
  altura: number;
  fundo: string;
  naMeta: boolean | null;
  rotuloFinal: string;
};

/** Teto, cor e rótulo de cada dia: a parte sem marcação, usada pelas duas versões. */
export function calcularDias({ dias, linhas = [], teto, unidade, cor = "var(--setor)" }: BarrasPorDiaBase) {
  const t = teto ?? tetoDoEixo(maiorValor([...dias.map((d) => d.valor), ...linhas.map((l) => l.valor)]));
  const meta = linhas.find((l) => l.tipo === "meta");
  const calculados: DiaCalculado[] = dias.map((d) => {
    const naMeta = meta ? d.valor >= meta.valor : null;
    const corBarra = naMeta === null ? cor : naMeta ? cores.boa.DEFAULT : cores.atencao.DEFAULT;
    const texto = d.texto ?? formatarNumero(d.valor);
    const situacao = naMeta === null ? "" : naMeta ? ", na meta" : ", abaixo da meta";
    return {
      ...d,
      altura: posicao(d.valor, t),
      fundo: d.hoje ? fundoParcial(corBarra) : corBarra,
      naMeta,
      rotuloFinal:
        d.rotulo ??
        `${d.dia}${d.semana ? ` ${d.semana}` : ""}: ${texto}${unidade ? ` ${unidade}` : ""}${situacao}${d.hoje ? ", parcial" : ""}`,
    };
  });
  return { teto: t, dias: calculados, linhas };
}

/**
 * A grade comum: área do gráfico, linhas de referência, colunas e eixo de baixo.
 * `coluna` desenha o invólucro de cada dia (span na versão de leitura, button na tocável).
 */
export function GradeBarrasPorDia({
  dias,
  linhas,
  teto,
  porte = "desempenho",
  className,
  rotuloGrafico,
  coluna,
}: {
  dias: DiaCalculado[];
  linhas: LinhaReferencia[];
  teto: number;
  porte?: PorteBarras;
  className?: string;
  /** role="img" + aria-label na área do gráfico (só a versão de leitura). */
  rotuloGrafico?: string;
  coluna: (dia: DiaCalculado, conteudo: ReactNode, classes: string) => ReactNode;
}) {
  const m = MEDIDAS_PORTE[porte];
  const colunas: CSSProperties = { gridTemplateColumns: `repeat(${Math.max(1, dias.length)}, minmax(0, 1fr))` };
  return (
    <div className={clsx("flex w-full min-w-0 flex-col gap-2", className)}>
      <div
        className={clsx("relative border-b border-borda-controle", m.altura)}
        {...(rotuloGrafico ? { role: "img", "aria-label": rotuloGrafico } : {})}
      >
        {linhas.map((l) => {
          const acima = (l.lado ?? (l.tipo === "meta" ? "abaixo" : "acima")) === "acima";
          return (
            <span
              key={`${l.tipo}-${l.valor}`}
              aria-hidden="true"
              className={clsx(
                "pointer-events-none absolute inset-x-0 z-[2] h-0 border-t-2",
                l.tipo === "meta" ? "border-dashed border-acao-claro" : "border-dotted border-texto-apoio",
              )}
              style={{ bottom: `${posicao(l.valor, teto)}%` }}
            >
              <span
                className={clsx(
                  "absolute right-0 whitespace-nowrap text-14 font-bold leading-[18px]",
                  l.tipo === "meta" ? "text-acao-claro-2" : "text-texto-2",
                  acima ? "-top-5" : "top-0.5",
                )}
              >
                {l.texto}
              </span>
            </span>
          );
        })}
        <div className={clsx("absolute inset-y-0 left-0 grid", m.margem)} style={colunas}>
          {dias.map((d) =>
            coluna(
              d,
              <>
                <span className="font-cond text-15 font-extrabold leading-none text-texto tablet:text-18">
                  {d.texto ?? formatarNumero(d.valor)}
                </span>
                <i className={clsx("block rounded-t-6", m.barra)} style={{ height: `${d.altura}%`, background: d.fundo }} />
              </>,
              "flex h-full min-w-0 flex-col items-center justify-end gap-1.5 rounded-t-10",
            ),
          )}
        </div>
      </div>
      <div aria-hidden="true" className={clsx("grid text-center", m.eixo)} style={colunas}>
        {dias.map((d) => (
          <span key={d.id} className="flex min-w-0 flex-col items-center gap-0.5 text-14 text-texto-apoio">
            <b className={clsx("text-14 tablet:text-15", d.hoje ? "text-setor-tes-claro" : "text-texto-2")}>{d.dia}</b>
            {d.semana && <span>{d.semana}</span>}
            {d.variacao !== undefined && (
              <span
                className={clsx(
                  "hidden font-bold tablet:inline",
                  d.variacao === null ? "text-texto-apoio" : d.variacao >= 0 ? "text-boa-claro" : "text-perda-claro",
                )}
              >
                {textoVariacao(d.variacao)}
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Legenda das barras e das linhas (na meta, abaixo, meta do dia, média). */
export function LegendaBarrasPorDia({ meta = true, media = true, className }: { meta?: boolean; media?: boolean; className?: string }) {
  return (
    <div className={clsx("flex flex-wrap gap-x-[18px] gap-y-1.5 text-14 text-texto-2", className)}>
      {meta && (
        <>
          <span className="inline-flex items-center gap-1.5">
            <i aria-hidden="true" className="inline-block size-2.5 rounded-3 bg-boa" />
            na meta
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i aria-hidden="true" className="inline-block size-2.5 rounded-3 bg-atencao" />
            abaixo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i aria-hidden="true" className="inline-block w-5 border-t-2 border-dashed border-acao-claro" />
            meta do dia
          </span>
        </>
      )}
      {media && (
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="inline-block w-5 border-t-2 border-dotted border-texto-apoio" />
          média
        </span>
      )}
    </div>
  );
}

export function BarrasPorDia({ rotulo, porte, className, ...base }: BarrasPorDiaProps) {
  const { teto, dias, linhas } = calcularDias(base);
  const descricao = `${rotulo}. ${dias.map((d) => d.rotuloFinal).join("; ")}${
    linhas.length ? `. ${linhas.map((l) => l.texto).join("; ")}` : ""
  }.`;
  return (
    <GradeBarrasPorDia
      dias={dias}
      linhas={linhas}
      teto={teto}
      porte={porte}
      className={className}
      rotuloGrafico={descricao}
      coluna={(d, conteudo, classes) => (
        <span key={d.id} aria-hidden="true" className={classes}>
          {conteudo}
        </span>
      )}
    />
  );
}
