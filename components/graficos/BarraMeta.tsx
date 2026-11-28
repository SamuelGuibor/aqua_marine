import clsx from "clsx";

import { posicao } from "@/lib/graficos/escala";
import { cores } from "@/lib/tema/tokens";

// Barra de ritmo da meta do mês (SCRUM-28). Server Component, sem JavaScript.
// Desenha: o feito (preenchido), o marcador do "esperado até ontem" (traço vertical) e a projeção
// (pontilhado do feito até onde o ritmo atual fecha o mês; seta na ponta quando passa da meta).
// As contas (pct, esperado, projeção) ficam no SCRUM-32: aqui só os percentuais prontos.
// O % grande e o texto "faz · precisa · fecha em" são do cartão da tela (3 lado a lado → empilhados).

export type BarraMetaProps = {
  /** Feito, em % da meta do mês. Trava em 0 a 100 no desenho. */
  pct: number | null;
  /** "Esperado até ontem", em % da meta (dias úteis decorridos). Sem ele, sem marcador. */
  esperadoPct?: number | null;
  /** Onde o ritmo atual fecha o mês, em % da meta. ≥ 100 desenha a seta de "passa". */
  projecaoPct?: number | null;
  /** Cor do feito, valor CSS. Padrão "var(--setor)". */
  cor?: string;
  /** Cor da projeção e da seta, valor CSS. Padrão: verde claro se fecha a meta, âmbar claro se não. */
  corProjecao?: string;
  /** Descrição completa para leitor de tela, ex.: "Injetora: 1.504 de 5.670, 27% da meta do mês; esperado até ontem 24%…". */
  rotulo: string;
  className?: string;
};

export function BarraMeta({ pct, esperadoPct, projecaoPct, cor = "var(--setor)", corProjecao, rotulo, className }: BarraMetaProps) {
  const feito = posicao(pct, 100);
  const temProjecao = projecaoPct !== null && projecaoPct !== undefined && Number.isFinite(projecaoPct);
  const passa = temProjecao && (projecaoPct as number) >= 100;
  const fimProjecao = temProjecao ? posicao(projecaoPct, 100) : feito;
  const corFim = corProjecao ?? (passa ? cores.boa.claro : cores.atencao.claro);
  const temEsperado = esperadoPct !== null && esperadoPct !== undefined && Number.isFinite(esperadoPct);

  return (
    <div role="img" aria-label={rotulo} className={clsx("relative mb-0.5 mr-[14px] mt-1 block h-[14px] min-w-0 flex-auto self-stretch", className)}>
      <span aria-hidden="true" className="absolute inset-0 rounded-full bg-fundo-trilho" />
      <span aria-hidden="true" className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${feito}%`, background: cor }} />
      {temProjecao && fimProjecao > feito && (
        <span
          aria-hidden="true"
          className="absolute top-1/2 -mt-px h-0 border-t-[3px] border-dotted"
          style={{ left: `${feito}%`, width: `${fimProjecao - feito}%`, borderColor: corFim }}
        />
      )}
      {temEsperado && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1.5 -top-1.5 -ml-[1.5px] w-[3px] rounded-2 bg-texto"
          style={{ left: `${posicao(esperadoPct, 100)}%` }}
        />
      )}
      {passa && (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width={18}
          height={18}
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="absolute -right-4 top-1/2 -mt-[9px]"
          style={{ color: corFim }}
        >
          <path d="M9 18l6-6-6-6" />
        </svg>
      )}
    </div>
  );
}

/** Legenda dos marcadores da BarraMeta (traço = esperado, pontilhado = projeção), para o cabeçalho do bloco. */
export function LegendaBarraMeta({ esperadoPct, className }: { esperadoPct?: number | null; className?: string }) {
  return (
    <span className={clsx("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-14 text-texto-apoio", className)}>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className="inline-block h-[14px] w-[3px] rounded-2 bg-texto" />
        esperado{esperadoPct !== null && esperadoPct !== undefined ? ` ${Math.round(esperadoPct)}%` : ""}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className="inline-block h-0 w-5 border-t-[3px] border-dotted border-boa-claro" />
        projeção
      </span>
    </span>
  );
}
