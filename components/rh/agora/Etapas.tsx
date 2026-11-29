import clsx from "clsx";

import { Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { AnelMeta } from "@/components/graficos/AnelMeta";
import { BarraDividida } from "@/components/graficos/BarraDividida";
import { formatarNumero } from "@/lib/formatar";
import { cores } from "@/lib/tema/tokens";

import type { Etapa, FaixaTeste } from "./contas";
import { ChipEtapa, COR_SETOR, COR_SETOR_CLARA, EstadoSetor } from "./pecas";

// "Produção hoje" (SCRUM-67): os três cartões de etapa ligados por setas, uma marcação só:
// - PC: 3 colunas (36 px), coluna com cabeçalho, anel 100 + número 60, faixa de teste e chips.
// - Tablet: 3 colunas (28 px), mais apertado (anel 72, número 44, nome curto "TESTE & EMB.").
// - Celular: lista; cada cartão vira uma linha (anel 52 · nome e estado · número 28 · chevron), barra de cor à
//   esquerda, sem faixa de teste nem chips (aparecem no resumo da tela cheia, SCRUM-68).
// O cartão inteiro é um botão que põe o setor em foco (aria-pressed); quem chama decide o que o foco faz.

export function FaixaDoTeste({ teste, className }: { teste: FaixaTeste; className?: string }) {
  return (
    <span className={clsx("flex-col gap-2 border-t border-fundo-trilho pt-3", className)}>
      <span className="flex flex-wrap items-baseline justify-between gap-x-2.5 gap-y-0.5 text-14 text-texto-2">
        <span>
          <b className="font-cond text-20 font-extrabold text-texto">{formatarNumero(teste.testadas)}</b> testadas
        </span>
        <span className="font-bold text-boa-claro">{teste.aprovacao} aprovadas</span>
      </span>
      <BarraDividida
        legenda={false}
        rotulo={teste.rotulo}
        partes={[
          { valor: teste.embaladas, cor: cores.boa.DEFAULT, rotulo: "aprovadas" },
          { valor: teste.reprovadas, cor: cores.perda.DEFAULT, rotulo: "reprovadas" },
        ]}
      />
    </span>
  );
}

function Chips({ etapa, className }: { etapa: Etapa; className?: string }) {
  return (
    <span className={clsx("flex-wrap gap-1.5", className)}>
      {etapa.chipVazio ? (
        <ChipEtapa rotulo={etapa.chipVazio} vazio />
      ) : (
        etapa.chips.map((c) => <ChipEtapa key={c.rotulo} rotulo={c.rotulo} valor={c.valor} />)
      )}
    </span>
  );
}

function Nome({ etapa, className }: { etapa: Etapa; className?: string }) {
  return (
    <span
      className={clsx("inline-flex min-w-0 items-center gap-1.5 font-bold tracking-[.04em]", className)}
      style={{ color: COR_SETOR_CLARA[etapa.setorId] }}
    >
      <span
        aria-hidden="true"
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-14 font-extrabold tracking-normal text-fundo"
        style={{ background: COR_SETOR[etapa.setorId] }}
      >
        {etapa.passo}
      </span>
      <span className="truncate tablet:hidden pc:inline">{etapa.nomeCaps}</span>
      <span className="hidden truncate tablet:inline pc:hidden">{etapa.nomeCurto}</span>
    </span>
  );
}

function rotuloDoAnel(e: Etapa) {
  return `${e.nome}: ${formatarNumero(e.valor)} de ${formatarNumero(e.meta)}`;
}

export function CartaoEtapa({
  etapa,
  selecionada,
  ultima,
  aoTocar,
}: {
  etapa: Etapa;
  selecionada: boolean;
  ultima: boolean;
  aoTocar?: () => void;
}) {
  return (
    <div className="relative flex min-w-0" data-etapa={etapa.setorId}>
      <button
        type="button"
        aria-pressed={selecionada}
        aria-label={etapa.rotulo}
        onClick={aoTocar}
        className={clsx(
          "relative min-w-0 flex-1 overflow-hidden rounded-16 border text-left",
          "grid grid-cols-[52px_minmax(0,1fr)_auto_20px] items-center gap-x-3 gap-y-1 py-3 pl-[18px] pr-3",
          "[grid-template-areas:'vis_nome_num_chev'_'vis_st_num_chev']",
          "tablet:flex tablet:flex-col tablet:items-stretch tablet:gap-3 tablet:px-3.5 tablet:pb-3.5 tablet:pt-[18px]",
          "pc:gap-3.5 pc:px-[18px] pc:pb-[18px] pc:pt-5",
          selecionada ? "border-acao-selecao bg-cartao-selecionado" : "border-borda bg-cartao hover:border-borda-hover",
          EFEITO_TOQUE,
        )}
      >
        <i
          aria-hidden="true"
          className="absolute bottom-0 left-0 top-0 w-1 tablet:bottom-auto tablet:right-0 tablet:h-1 tablet:w-auto"
          style={{ background: COR_SETOR[etapa.setorId] }}
        />
        <span className="contents tablet:flex tablet:flex-wrap tablet:items-center tablet:justify-between tablet:gap-x-2 tablet:gap-y-1.5">
          <Nome etapa={etapa} className="text-14 [grid-area:nome] tablet:gap-2 tablet:text-15 tablet:tracking-[.08em]" />
          <EstadoSetor estado={etapa.estado} className="[grid-area:st]" />
        </span>
        <span className="contents tablet:flex tablet:min-w-0 tablet:items-center tablet:gap-3 pc:gap-[18px]">
          <AnelMeta
            pct={etapa.pct}
            rotulo={rotuloDoAnel(etapa)}
            cor={COR_SETOR[etapa.setorId]}
            className="size-[52px] [grid-area:vis] tablet:size-[72px] pc:size-[100px]"
          />
          <span className="flex min-w-0 flex-col items-end gap-0.5 [grid-area:num] tablet:items-start tablet:gap-1.5">
            {/* Número grande demais para a coluna do tablet: "/ 270" desce de linha em vez de cortar. */}
            <span className="flex flex-wrap items-baseline justify-end gap-x-1.5 whitespace-nowrap tablet:justify-start">
              <b className="font-cond text-28 font-extrabold leading-none tablet:text-44 pc:text-60">
                {formatarNumero(etapa.valor)}
              </b>
              <span className="text-14 font-bold text-texto-apoio tablet:text-18 pc:text-22">/ {formatarNumero(etapa.meta)}</span>
            </span>
            <span className="text-14 text-texto-apoio tablet:text-15 tablet:text-texto-2">{etapa.unidade}</span>
          </span>
        </span>
        {etapa.teste && <FaixaDoTeste teste={etapa.teste} className="hidden tablet:flex" />}
        <Chips etapa={etapa} className="hidden tablet:mt-auto tablet:flex" />
        <Icone nome="chevron-direita" className="text-texto-icone-fraco [grid-area:chev] tablet:hidden" />
      </button>
      {!ultima && (
        <Icone
          nome="seta-direita"
          traco={2.5}
          className={clsx(
            "absolute -bottom-[18px] left-[34px] size-5 rotate-90 text-borda-seta",
            "tablet:-right-[27px] tablet:bottom-auto tablet:left-auto tablet:top-1/2 tablet:size-[26px] tablet:-translate-y-1/2 tablet:rotate-0",
            "pc:-right-[31px]",
          )}
        />
      )}
    </div>
  );
}

/** O resumo grande da etapa na tela cheia do celular (SCRUM-68): anel 100, número 60, faixa de teste e chips. */
export function ResumoEtapa({ etapa }: { etapa: Etapa }) {
  return (
    <div className="flex flex-col gap-3.5 rounded-16 border border-borda bg-cartao p-4" aria-label={etapa.rotulo} role="group">
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <span className="inline-flex min-w-0 items-center gap-2 text-15 font-bold tracking-[.08em]" style={{ color: COR_SETOR_CLARA[etapa.setorId] }}>
          <span
            aria-hidden="true"
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-14 font-extrabold tracking-normal text-fundo"
            style={{ background: COR_SETOR[etapa.setorId] }}
          >
            {etapa.passo}
          </span>
          <span className="truncate">{etapa.nomeCaps}</span>
        </span>
        <EstadoSetor estado={etapa.estado} />
      </span>
      <span className="flex min-w-0 items-center gap-[18px]">
        <AnelMeta pct={etapa.pct} rotulo={rotuloDoAnel(etapa)} cor={COR_SETOR[etapa.setorId]} tamanho={100} />
        <span className="flex min-w-0 flex-col gap-1.5">
          <span className="flex items-baseline gap-1.5 whitespace-nowrap">
            <b className="font-cond text-60 font-extrabold leading-none">{formatarNumero(etapa.valor)}</b>
            <span className="text-22 font-bold text-texto-apoio">/ {formatarNumero(etapa.meta)}</span>
          </span>
          <span className="text-15 text-texto-2">{etapa.unidade}</span>
        </span>
      </span>
      {etapa.teste && <FaixaDoTeste teste={etapa.teste} className="flex" />}
      <Chips etapa={etapa} className="flex" />
    </div>
  );
}
