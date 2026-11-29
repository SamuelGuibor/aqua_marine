"use client";

import clsx from "clsx";
import { useId } from "react";

import { Botao, ChipFiltro, Esqueleto, Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import { formatarDataCurta, formatarHora, formatarMedida } from "@/lib/formatar";

import { IconeRH } from "../IconeRH";
import type { FiltroMedida } from "./contas";

// Cabeçalho da tela Agora (SCRUM-67): título, chip do dia, ponto "ao vivo" com a hora da última leitura e o
// filtro MEDIDA. Do tablet para cima o filtro fica à vista em segmentos (40/44 px; rola de lado no tablet); no
// celular vira o botão "Filtros" (48) que abre a folha de baixo, e a medida ativa vira o chip "3 m ×".

export type OpcaoMedida = { valor: FiltroMedida; texto: string; longo: string };

export type CabecalhoAgoraProps = {
  /** `AAAA-MM-DD`; `null` enquanto carrega. */
  dia: string | null;
  /** Hora (ISO) da última leitura que deu certo. */
  lidoEm: string | null;
  /** A última leitura falhou: o ponto para e o texto vira "sem atualizar desde". */
  falhou: boolean;
  opcoes: readonly OpcaoMedida[];
  medida: FiltroMedida;
  aoMudarMedida?: (m: FiltroMedida) => void;
  folhaAberta: boolean;
  aoMudarFolha: (aberta: boolean) => void;
};

function Segmentos({ opcoes, medida, aoMudarMedida }: Pick<CabecalhoAgoraProps, "opcoes" | "medida" | "aoMudarMedida">) {
  const id = useId();
  return (
    <div className="hidden min-w-0 max-w-full items-center gap-2.5 tablet:flex" role="group" aria-labelledby={id}>
      <span id={id} className="text-14 font-bold tracking-[.08em] text-texto-apoio">
        MEDIDA
      </span>
      <div className="flex min-w-0 gap-1 overflow-x-auto rounded-12 border border-borda bg-cartao p-1 [scrollbar-width:none] pc:overflow-visible">
        {opcoes.map((o) => {
          const ativa = o.valor === medida;
          return (
            <button
              key={o.texto}
              type="button"
              aria-pressed={ativa}
              title={o.longo}
              onClick={() => aoMudarMedida?.(o.valor)}
              className={clsx(
                "h-toque inline-flex min-w-[52px] flex-none items-center justify-center whitespace-nowrap rounded-9 px-3.5 text-15 font-bold",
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

function FolhaDeFiltros({ opcoes, medida, aoMudarMedida, folhaAberta, aoMudarFolha }: CabecalhoAgoraProps) {
  return (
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
      <span className="text-14 font-bold tracking-[.08em] text-texto-apoio">MEDIDA</span>
      <div className="flex flex-col gap-1.5" role="group" aria-label="Medida">
        {opcoes.map((o) => {
          const ativa = o.valor === medida;
          return (
            <button
              key={o.texto}
              type="button"
              aria-pressed={ativa}
              onClick={() => aoMudarMedida?.(o.valor)}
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
    </Sobreposicao>
  );
}

export function CabecalhoAgora(props: CabecalhoAgoraProps) {
  const { dia, lidoEm, falhou, medida, aoMudarMedida, aoMudarFolha } = props;
  return (
    <div
      className={clsx(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 [grid-template-areas:'t_f'_'s_s']",
        "tablet:flex tablet:flex-wrap tablet:items-end tablet:justify-between tablet:gap-x-6 tablet:gap-y-3",
      )}
    >
      <div className="contents tablet:block tablet:min-w-0">
        <h1 className="font-cond text-36 font-extrabold leading-none [grid-area:t] tablet:text-44">Agora</h1>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-14 text-texto-apoio [grid-area:s] tablet:mt-2 tablet:gap-x-3.5 tablet:text-15">
          {dia ? (
            <>
              <span className="rounded-8 bg-cartao-selecionado px-2.5 py-[3px] font-bold text-acao-claro-2">
                {formatarDataCurta(dia)}
              </span>
              <span className="inline-flex items-center gap-2" data-ao-vivo={falhou ? "parado" : "vivo"}>
                <span
                  aria-hidden="true"
                  className={clsx("size-2 shrink-0 rounded-full", falhou ? "bg-borda-forte" : "pulso-ao-vivo bg-boa")}
                />
                {lidoEm ? `${falhou ? "sem atualizar desde" : "atualizado"} ${formatarHora(lidoEm, true)}` : "atualizando…"}
              </span>
            </>
          ) : (
            <Esqueleto className="h-6 w-56" rotulo="Carregando a hora da leitura" />
          )}
        </div>
      </div>
      <Segmentos {...props} />
      <div className="flex items-center gap-2 justify-self-end [grid-area:f] tablet:hidden">
        {medida !== null && (
          <ChipFiltro rotulo={formatarMedida(medida, "curta")} aoTirar={() => aoMudarMedida?.(null)} className="h-[48px]" />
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
      <FolhaDeFiltros {...props} />
    </div>
  );
}
