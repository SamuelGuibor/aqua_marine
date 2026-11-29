"use client";

import clsx from "clsx";
import { useId } from "react";

import { EFEITO_TOQUE } from "@/components/base/estilos";
import { BarraMeta, LegendaBarraMeta } from "@/components/graficos/BarraMeta";
import { IconeRH, type NomeIconeRH } from "@/components/rh/IconeRH";
import type { MetasDoMes } from "@/lib/dominio/desempenho";
import type { SetorId } from "@/lib/dominio/tablets";
import { cores } from "@/lib/tema/tokens";

import { cartaoMeta, type IdNumeroDesempenho, legendaDasMetas, type NumeroDesempenho } from "./textos";

// Os dois primeiros blocos do RH · Desempenho (SCRUM-70): "Números do período" (4 cartões; "i" abre a conta, uma
// dica por vez) e "Metas do mês" (3 cartões-botão que abrem o painel Metas). PC: 4 em linha (38) e metas lado a lado
// (56); tablet: 4 em linha e metas empilhadas num card (48); celular: 2 × 2 (32) e metas empilhadas (44).

const ICONE: Record<IdNumeroDesempenho, NomeIconeRH> = {
  placas: "pedidos",
  area: "area",
  perdas: "desempenho",
  tempo: "relogio",
  participacao: "eficiencia",
};

export const COR_DO_SETOR: Record<SetorId, string> = {
  inj: cores.setor.inj.DEFAULT,
  mon: cores.setor.mon.DEFAULT,
  tes: cores.setor.tes.DEFAULT,
};

/** Minigráfico de linha de poucos pontos (perdas por dia), sem eixo. */
function MiniLinha({ pontos }: { pontos: readonly number[] }) {
  const max = Math.max(...pontos, 0.0001);
  const passo = pontos.length > 1 ? 100 / (pontos.length - 1) : 0;
  const xy = pontos.map((v, i) => `${(i * passo).toFixed(2)},${(36 - (v / max) * 30).toFixed(2)}`).join(" ");
  return (
    <svg aria-hidden="true" viewBox="0 0 100 40" preserveAspectRatio="none" className="h-8 w-full max-w-[120px] overflow-visible tablet:w-20">
      <polyline points={xy} fill="none" stroke={cores.perda.linha} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function CartaoNumero({ numero, aberta, aoAlternar }: { numero: NumeroDesempenho; aberta: boolean; aoAlternar: () => void }) {
  const idDica = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-14 border border-borda bg-cartao px-3 pb-3.5 pt-3 tablet:px-4 tablet:pb-4 tablet:pt-3.5" data-numero={numero.id}>
      <span className="flex min-h-9 items-start gap-1.5 text-14 font-semibold text-texto-2 tablet:min-h-10 tablet:items-center tablet:gap-2 tablet:text-15">
        <IconeRH nome={ICONE[numero.id]} className="mt-0.5 shrink-0 text-texto-apoio tablet:mt-0" />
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
      <span className="flex flex-wrap items-baseline gap-x-1.5 whitespace-nowrap">
        <b className={clsx("font-cond text-32 font-extrabold leading-none tablet:text-38", numero.tom === "perda" ? "text-perda-claro" : "text-texto")}>
          {numero.valor}
        </b>
        {numero.unidade && <span className="text-16 font-semibold text-texto-apoio">{numero.unidade}</span>}
      </span>
      <small className="text-14 text-texto-apoio">{numero.nota}</small>
      {numero.mini && (
        <span className="flex flex-col gap-1 tablet:flex-row tablet:items-center tablet:gap-2.5">
          <MiniLinha pontos={numero.mini.pontos} />
          <span className="text-14 font-bold text-perda-claro">{numero.mini.tendencia}</span>
        </span>
      )}
      {aberta && (
        <span id={idDica} className="rounded-8 border border-borda-acao bg-acao-fundo-dica px-2.5 py-2 text-14 leading-[1.35] text-acao-claro-2">
          {numero.dica}
        </span>
      )}
    </div>
  );
}

export function NumerosDoPeriodo({
  numeros,
  dica,
  aoMudarDica,
  className,
}: {
  numeros: readonly NumeroDesempenho[];
  dica: IdNumeroDesempenho | null;
  aoMudarDica: (d: IdNumeroDesempenho | null) => void;
  className?: string;
}) {
  return (
    <section aria-label="Números do período" className={clsx("grid grid-cols-2 gap-2.5 tablet:grid-cols-4 tablet:gap-3.5", className)}>
      {numeros.map((n) => (
        <CartaoNumero key={n.id} numero={n} aberta={dica === n.id} aoAlternar={() => aoMudarDica(dica === n.id ? null : n.id)} />
      ))}
    </section>
  );
}

function Seta({ cima }: { cima: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <path d={cima ? "M12 19V5M5 12l7-7 7 7" : "M12 5v14M5 12l7 7 7-7"} />
    </svg>
  );
}

export function MetasDoMesBloco({
  metas,
  setorFiltrado,
  aoAbrirMetas,
  className,
}: {
  metas: MetasDoMes;
  setorFiltrado: SetorId | null;
  aoAbrirMetas: () => void;
  className?: string;
}) {
  const legenda = legendaDasMetas(metas);
  return (
    <section aria-labelledby="desempenho-metas" className={clsx("flex flex-col gap-3", className)} data-bloco="metas">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
        <h2 id="desempenho-metas" className="text-20 font-bold">
          Metas do mês
        </h2>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-14 text-texto-apoio">
          <LegendaBarraMeta esperadoPct={metas.esperadoPct} />
          {legenda.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </span>
      </div>
      <div className="flex flex-col gap-2.5 tablet:gap-0 tablet:overflow-hidden tablet:rounded-16 tablet:border tablet:border-borda tablet:bg-cartao pc:grid pc:grid-cols-3 pc:gap-3.5 pc:overflow-visible pc:rounded-none pc:border-0 pc:bg-transparent">
        {metas.setores.map((m, i) => {
          const c = cartaoMeta(m, metas);
          const esmaecido = setorFiltrado !== null && setorFiltrado !== m.setorId;
          return (
            <button
              key={m.setorId}
              type="button"
              aria-haspopup="dialog"
              aria-label={c.rotulo}
              onClick={aoAbrirMetas}
              data-meta={m.setorId}
              data-esmaecido={esmaecido || undefined}
              style={{ "--setor": COR_DO_SETOR[m.setorId] } as React.CSSProperties}
              className={clsx(
                "flex min-w-0 flex-col gap-2.5 rounded-14 border border-borda bg-cartao p-4 text-left transition-opacity duration-150 hover:border-borda-hover",
                "tablet:rounded-none tablet:border-0 tablet:px-5 tablet:py-4 pc:rounded-16 pc:border pc:p-5",
                i > 0 && "tablet:border-t tablet:border-borda pc:border-t",
                esmaecido && "opacity-35",
                EFEITO_TOQUE,
              )}
            >
              <span className="flex items-center justify-between gap-3">
                <span className="inline-flex min-w-0 items-center gap-2 text-16 font-bold">
                  <i aria-hidden="true" className="inline-block size-3 shrink-0 rounded-3" style={{ background: COR_DO_SETOR[m.setorId] }} />
                  <span className="truncate">{c.nome}</span>
                </span>
                <span className={clsx("inline-flex flex-none items-center gap-1 text-14 font-bold", c.bate ? "text-boa-claro" : "text-atencao-claro")}>
                  <Seta cima={c.bate} />
                  {c.estado}
                </span>
              </span>
              <span className="flex flex-wrap items-baseline gap-x-2.5">
                <b className="font-cond text-44 font-extrabold leading-none tablet:text-48 pc:text-56">{c.pct}</b>
                <span className="text-16 font-semibold text-texto-2">{c.feito}</span>
              </span>
              <BarraMeta
                pct={m.pct}
                esperadoPct={metas.esperadoPct}
                projecaoPct={m.projecaoPct}
                cor={COR_DO_SETOR[m.setorId]}
                rotulo={c.rotuloBarra}
              />
              <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-14 text-texto-apoio">
                <span>
                  faz <b className="text-texto">{c.faz}</b> · precisa <b className="text-texto">{c.precisa}</b> /dia
                </span>
                <span>
                  fecha em <b className={c.bate ? "text-boa-claro" : "text-atencao-claro"}>{c.fechaEm}</b>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
