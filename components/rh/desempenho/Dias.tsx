"use client";

import clsx from "clsx";
import { type ReactNode, useEffect, useRef } from "react";

import { LegendaBarrasPorDia } from "@/components/graficos/BarrasPorDia";
import { BarrasPorDiaTocavel } from "@/components/graficos/BarrasPorDiaTocavel";
import { LinhaTendencia } from "@/components/graficos/LinhaTendencia";
import { chaveCelula, LegendaMatriz, MatrizDiaSetor } from "@/components/graficos/MatrizDiaSetor";
import { NOME_SETOR } from "@/components/base/RotuloSetor";
import { ddmm, type Desempenho, SETORES } from "@/lib/dominio/desempenho";
import { diaDaSemana as diaDaSemanaLonga } from "@/lib/dominio/historico";
import type { SetorId } from "@/lib/dominio/tablets";
import { formatarNumero, formatarPct } from "@/lib/formatar";

import { celulaCasa, celulaDaMatriz, leituraDoDia, leituraPadrao, tendenciaDePerdas } from "./textos";
import { COR_DO_SETOR } from "./Topo";

// "Por dia" e "Registros" do RH · Desempenho (SCRUM-71). Por dia: barras (montadas + embaladas) com meta e média, e a
// linha de perdas no mesmo eixo de dias; tocar numa coluna seleciona o dia (`?dia=`), sem filtrar os outros blocos.
// Registros: a matriz dia × setor (setor × dia do tablet para cima, invertida no celular); tocar numa célula abre o
// registro (`?registro=inj-0911`). Com mais dias do que cabem, o gráfico e a matriz rolam de lado por dentro do bloco,
// com o dia mais recente à vista; a página não rola de lado.

/** Largura mínima de uma coluna de dia quando o período passa de uma semana (aí o bloco rola de lado). */
const COLUNA_MIN = 76;
/** Até aqui os dias cabem na largura do bloco, como no protótipo (5 a 7 dias). */
const DIAS_QUE_CABEM = 7;

/** Rola o conteúdo até o fim (o dia mais recente) ao montar. */
function RolaDeLado({ dias, recuo, children, className }: { dias: number; recuo: number; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [dias]);
  return (
    <div ref={ref} className={clsx("min-w-0 overflow-x-auto overscroll-x-contain [scrollbar-width:thin]", className)} data-rola-de-lado="">
      <div style={dias > DIAS_QUE_CABEM ? { minWidth: recuo + dias * COLUNA_MIN } : undefined}>{children}</div>
    </div>
  );
}

export function PorDia({
  dados,
  dia,
  aoMudarDia,
  className,
}: {
  dados: Desempenho;
  dia: string | null;
  aoMudarDia: (dia: string | null) => void;
  className?: string;
}) {
  const serie = dados.serie;
  const escolhido = serie.dias.find((d) => d.dia === dia) ?? null;
  const media = serie.media === null ? null : Math.round(serie.media);
  const tendencia = tendenciaDePerdas(serie.dias);
  const pontos = serie.dias.filter((d) => d.perdasPct !== null);
  const perdasPct = dados.numeros.perdasPct;
  return (
    <section aria-labelledby="desempenho-por-dia" className={clsx("flex min-w-0 flex-col gap-4 rounded-16 border border-borda bg-cartao p-4 tablet:p-5", className)} data-bloco="por-dia">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="desempenho-por-dia" className="text-20 font-bold">
          Por dia
        </h2>
        <p aria-live="polite" className="text-15 font-semibold text-texto" data-leitura-dia="">
          {escolhido ? leituraDoDia(escolhido) : leituraPadrao(dados)}
        </p>
      </div>
      <RolaDeLado dias={serie.dias.length} recuo={84}>
        <BarrasPorDiaTocavel
          rotulo="Produção por dia, montadas e embaladas"
          unidade="placas"
          dias={serie.dias.map((d) => ({
            id: d.dia,
            dia: ddmm(d.dia),
            semana: d.semana,
            valor: d.valor,
            variacao: d.variacao,
            rotulo: `${ddmm(d.dia)} ${diaDaSemanaLonga(d.dia)}: ${formatarNumero(d.valor)} placas, ${d.naMeta ? "na meta" : "abaixo da meta"}`,
          }))}
          linhas={[
            { tipo: "meta", valor: serie.meta, texto: `meta ${formatarNumero(serie.meta)}` },
            ...(media !== null ? [{ tipo: "media" as const, valor: media, texto: `média ${formatarNumero(media)}` }] : []),
          ]}
          selecionado={dia}
          aoSelecionar={aoMudarDia}
        />
        <div className="mt-3 flex flex-col gap-1">
          <span className="flex flex-wrap items-center justify-between gap-2 text-14 font-bold uppercase tracking-[.08em] text-texto-apoio">
            PERDAS
            {tendencia && <span className="normal-case tracking-normal text-perda-claro">{tendencia}</span>}
          </span>
          {pontos.length > 0 ? (
            <LinhaTendencia
              pontos={serie.dias.map((d) => ({ id: d.dia, valor: d.perdasPct ?? 0, texto: formatarPct(d.perdasPct, 1), rotulo: ddmm(d.dia) }))}
              media={perdasPct === null ? undefined : { valor: perdasPct, texto: `média ${formatarPct(perdasPct, 2)}` }}
              selecionado={dia}
              rotulo={`Perdas por dia: ${serie.dias.map((d) => `${ddmm(d.dia)} ${formatarPct(d.perdasPct, 1)}`).join("; ")}; média ${formatarPct(perdasPct, 2)}`}
            />
          ) : (
            <p className="text-14 text-texto-apoio">Sem perdas registradas no período.</p>
          )}
        </div>
      </RolaDeLado>
      <LegendaBarrasPorDia />
    </section>
  );
}

const ROTULO_UNIDADE: Record<SetorId, string> = { inj: "boas", mon: "montadas", tes: "embaladas" };

export function Registros({
  dados,
  setor,
  medida,
  origem,
  aberta,
  aoAbrir,
  className,
}: {
  dados: Desempenho;
  setor: SetorId | null;
  medida: number | null;
  origem: string | null;
  /** Chave da célula aberta (`inj:2026-11-09`). */
  aberta: string | null;
  aoAbrir: (setor: SetorId, dia: string) => void;
  className?: string;
}) {
  const celulas: Record<string, ReturnType<typeof celulaDaMatriz>> = {};
  const esmaecidas: string[] = [];
  for (const s of SETORES) {
    for (const d of dados.dias) {
      const chave = chaveCelula(s, d);
      const c = dados.celulas[chave];
      celulas[chave] = celulaDaMatriz(c);
      if (!celulaCasa(c, { medida, origem })) esmaecidas.push(chave);
    }
  }
  return (
    <section aria-labelledby="desempenho-registros" className={clsx("flex min-w-0 flex-col gap-4 rounded-16 border border-borda bg-cartao p-4 tablet:p-5", className)} data-bloco="registros">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="desempenho-registros" className="text-20 font-bold">
          Registros
        </h2>
        <LegendaMatriz nomeRh="Administração" />
      </div>
      <RolaDeLado dias={dados.dias.length} recuo={170} className="hidden tablet:block">
        <MatrizDiaSetor
          rotulo="Registros por setor e dia"
          unidade="placas"
          textoOrigemRh="lançado pela Administração"
          setores={SETORES.map((s) => ({ id: s, nome: NOME_SETOR[s], curto: s === "tes" ? "Teste & Emb." : NOME_SETOR[s], unidade: ROTULO_UNIDADE[s], cor: COR_DO_SETOR[s] }))}
          dias={dados.dias.map((d) => ({ id: d, dia: ddmm(d), semana: semanaCurtaDe(dados, d), semanaLonga: diaDaSemanaLonga(d) }))}
          celulas={celulas}
          selecionada={aberta}
          esmaecidos={setor ? SETORES.filter((s) => s !== setor) : []}
          esmaecidas={esmaecidas}
          aoAbrir={(s, d) => aoAbrir(s as SetorId, d)}
          className="[&>div:last-child]:!hidden"
        />
      </RolaDeLado>
      <MatrizDiaSetor
        rotulo="Registros por dia e setor"
        unidade="placas"
        textoOrigemRh="lançado pela Administração"
        setores={SETORES.map((s) => ({ id: s, nome: NOME_SETOR[s], curto: s === "tes" ? "Teste & Emb." : NOME_SETOR[s], unidade: ROTULO_UNIDADE[s], cor: COR_DO_SETOR[s] }))}
        dias={dados.dias.map((d) => ({ id: d, dia: ddmm(d), semana: semanaCurtaDe(dados, d), semanaLonga: diaDaSemanaLonga(d) }))}
        celulas={celulas}
        selecionada={aberta}
        esmaecidos={setor ? SETORES.filter((s) => s !== setor) : []}
        esmaecidas={esmaecidas}
        aoAbrir={(s, d) => aoAbrir(s as SetorId, d)}
        className="tablet:hidden [&>div:first-child]:!hidden"
      />
    </section>
  );
}

const semanaCurtaDe = (dados: Desempenho, dia: string) => dados.serie.dias.find((d) => d.dia === dia)?.semana;
