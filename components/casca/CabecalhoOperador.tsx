"use client";

import type { ReactNode } from "react";

import { Botao } from "@/components/base/Botao";
import { BotaoVoltar } from "@/components/base/BotaoVoltar";
import { PilulaEstado } from "@/components/base/PilulaEstado";
import { RotuloSetor } from "@/components/base/RotuloSetor";
import { Logo } from "@/components/Logo";
import type { SituacaoSetor } from "@/lib/consultas/agora";
import type { SetorId } from "@/lib/dominio/tablets";

import { BotaoTelaCheia } from "./BotaoTelaCheia";
import { PILULA_DA_SITUACAO } from "./cores";
import { Relogio } from "./Relogio";

// Barra do setor (SCRUM-45), igual em Injetora, Montagem e Teste & Embalagem (docs/mapa/injetora.md §2.1).
// Uma marcação só; o arranjo troca por CSS:
// - celular: 2 linhas (voltar, setor e data, pílula à direita / "Pausar" e "Histórico" dividindo a largura e o
//   relógio), margem 12 e 10 em cima e embaixo; em só leitura, a etiqueta numa 3ª linha;
// - tablet (768): 1 linha que pode quebrar, sem sufixo e sem logo, margem 24;
// - posto (1280): 1 linha de 68 px (com a borda), com o sufixo do setor e o logo 44 à direita.
// "Pausar" e o voltar são encaixes: sem `aoPausar` o botão não aparece; `voltar` substitui o voltar padrão.

export type CabecalhoOperadorProps = {
  setor: SetorId;
  /** Texto de apoio depois do nome (ex.: "Produção de placas"); só a partir de 1280. */
  sufixo?: string;
  situacao: SituacaoSetor;
  /** Substitui a palavra da pílula (ex.: "Pausado · Manutenção"). */
  textoSituacao?: string;
  /** Sessão de RH/Admin sem tablet do setor: etiqueta "Só leitura" e "Pausar" desabilitado. */
  somenteLeitura?: boolean;
  hrefVoltar?: string;
  /** Encaixe no lugar do voltar padrão. */
  voltar?: ReactNode;
  hrefHistorico: string;
  /** Ação do "Pausar"; sem ela o botão não aparece. */
  aoPausar?: () => void;
  /** Rótulo do botão de pausa ("Retomar" com pausa aberta). */
  rotuloPausar?: string;
  /** Ícone do botão de pausa ("play" no Retomar). */
  iconePausar?: "pausa" | "play";
  /** Galeria: data e hora paradas. */
  dataFixa?: string;
  horaFixa?: string;
};

export function CabecalhoOperador({
  setor,
  sufixo,
  situacao,
  textoSituacao,
  somenteLeitura = false,
  hrefVoltar = "/fabrica",
  voltar,
  hrefHistorico,
  aoPausar,
  rotuloPausar = "Pausar",
  iconePausar = "pausa",
  dataFixa,
  horaFixa,
}: CabecalhoOperadorProps) {
  return (
    <header
      data-barra-setor
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2.5 border-b border-borda-nav bg-nav px-3 py-2.5 tablet:gap-x-4 tablet:px-6 posto:h-[68px] posto:flex-nowrap posto:py-0"
    >
      {voltar ?? <BotaoVoltar href={hrefVoltar} rotulo="Voltar para Setores" tamanho={48} />}

      <div className="flex min-w-0 flex-1 flex-col gap-1 tablet:flex-none">
        <RotuloSetor
          setor={setor}
          caixaAlta
          tamanho={14}
          quadrado={12}
          sufixo={sufixo}
          classeSufixo="hidden posto:inline"
          className="leading-tight"
        />
        <Relogio
          formato="data"
          fixo={dataFixa}
          className="block min-h-[22px] whitespace-nowrap font-cond text-22 font-extrabold leading-none text-texto tablet:min-h-[26px] tablet:text-26"
        />
      </div>

      <div className="ml-auto flex min-w-0 max-w-[50%] items-center tablet:ml-0 tablet:max-w-full">
        <PilulaEstado
          estado={PILULA_DA_SITUACAO[situacao]}
          texto={textoSituacao}
          pulsando={situacao === "rodando"}
          className="tablet:text-15 posto:text-16"
        />
      </div>

      {somenteLeitura && (
        // No celular desce para uma linha própria, embaixo dos botões: a pílula fica com o espaço dela inteiro.
        <div className="order-last flex basis-full tablet:order-none tablet:basis-auto">
          <span className="shrink-0 whitespace-nowrap rounded-full border border-borda-controle px-3 py-1 text-14 font-bold leading-tight text-texto-2">
            Só leitura
          </span>
        </div>
      )}

      <div className="flex basis-full items-center gap-2.5 tablet:ml-auto tablet:basis-auto tablet:gap-3">
        {/* Celular: colunas iguais (metade cada), qualquer que seja a largura do texto na fonte do aparelho. */}
        <div className="grid min-w-0 flex-1 grid-flow-col auto-cols-[minmax(0,1fr)] gap-2.5 tablet:flex tablet:flex-none tablet:gap-3">
          {aoPausar && (
            <Botao
              variante="atencao"
              altura={48}
              icone={iconePausar}
              onClick={aoPausar}
              disabled={somenteLeitura}
              className="min-w-0"
            >
              {rotuloPausar}
            </Botao>
          )}
          <Botao href={hrefHistorico} variante="secundario" altura={48} icone="calendario" className="min-w-0">
            Histórico
          </Botao>
        </div>
        <Relogio
          formato="hora"
          fixo={horaFixa}
          className="min-w-[3.2em] shrink-0 text-right font-cond text-28 font-bold tabular-nums leading-none text-texto"
        />
        <BotaoTelaCheia className="shrink-0" />
      </div>

      <Logo forma="simbolo" tamanho={44} className="hidden posto:block" />
    </header>
  );
}

/** Barra enquanto a sessão e o vínculo são conferidos: mesma altura, sem pílula nem ações. */
export function EsqueletoCabecalhoOperador({ setor, sufixo }: { setor: SetorId; sufixo?: string }) {
  return (
    <header
      aria-busy="true"
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2.5 border-b border-borda-nav bg-nav px-3 py-2.5 tablet:gap-x-4 tablet:px-6 posto:h-[68px] posto:flex-nowrap posto:py-0"
    >
      <span aria-hidden="true" className="h-12 w-12 shrink-0 rounded-12 border border-borda-controle bg-cartao" />
      <div className="flex min-w-0 flex-1 flex-col gap-1 tablet:flex-none">
        <RotuloSetor setor={setor} caixaAlta tamanho={14} quadrado={12} sufixo={sufixo} classeSufixo="hidden posto:inline" />
        <span aria-hidden="true" className="block h-[22px] w-32 rounded-6 bg-cartao tablet:h-[26px]" />
      </div>
      <span aria-hidden="true" className="block h-12 basis-full tablet:basis-auto" />
      <Logo forma="simbolo" tamanho={44} className="ml-auto hidden posto:block" />
    </header>
  );
}
