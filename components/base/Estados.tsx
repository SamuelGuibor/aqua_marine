import clsx from "clsx";
import type { ReactNode } from "react";

import { Botao } from "./Botao";
import { Icone, type NomeIcone } from "./Icone";

// Vazio, carregando e erro: o mesmo jeito em todas as telas.
// Carregando e erro não existem no protótipo; o padrão foi aprovado no SCRUM-26 (28/11):
// Esqueleto em blocos azulejo-botao e EstadoErro na linguagem da faixa âmbar de pausa.

export type EstadoVazioProps = {
  texto: ReactNode;
  /** Linha de apoio embaixo do texto. */
  detalhe?: ReactNode;
  icone?: NomeIcone;
  /** Botão ou link, ex.: <Botao href="/admin/tablets?novo=1">Novo tablet</Botao>. */
  acao?: ReactNode;
  className?: string;
};

export function EstadoVazio({ texto, detalhe, icone, acao, className }: EstadoVazioProps) {
  return (
    <div
      className={clsx(
        "flex flex-col items-center gap-3 rounded-14 border-2 border-dashed border-borda-controle px-5 py-8 text-center",
        className,
      )}
    >
      {icone && <Icone nome={icone} tamanho={28} className="text-texto-icone-fraco" />}
      <p className="text-18 font-semibold text-texto-2">{texto}</p>
      {detalhe && <p className="max-w-md text-16 text-texto-apoio">{detalhe}</p>}
      {acao}
    </div>
  );
}

const FORMAS = {
  linha: "h-4 rounded-6",
  titulo: "h-8 rounded-8",
  bloco: "h-24 rounded-12",
  cartao: "h-40 rounded-16",
  circulo: "aspect-square rounded-full",
} as const;

export type EsqueletoProps = {
  forma?: keyof typeof FORMAS;
  /** Quantas repetições (linhas de texto, por exemplo). */
  quantas?: number;
  /** Classe de cada bloco (largura e altura do conteúdo que ele substitui). */
  className?: string;
  /** Texto para leitor de tela (padrão "Carregando"). */
  rotulo?: string;
};

export function Esqueleto({ forma = "linha", quantas = 1, className, rotulo = "Carregando" }: EsqueletoProps) {
  return (
    <div role="status" aria-label={rotulo} className="flex flex-col gap-2">
      {Array.from({ length: quantas }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className={clsx(
            // Pulso some com prefers-reduced-motion (globals.css).
            "w-full animate-pulse bg-azulejo-botao",
            FORMAS[forma],
            // A última linha mais curta, como texto de verdade.
            forma === "linha" && quantas > 1 && i === quantas - 1 && "w-3/5",
            className,
          )}
        />
      ))}
    </div>
  );
}

export type EstadoErroProps = {
  titulo?: ReactNode;
  texto?: ReactNode;
  /** Botão "Tentar de novo" (só de Client Component). */
  aoTentar?: () => void;
  /** Ou link que recarrega a tela. */
  hrefTentar?: string;
  rotuloTentar?: string;
  className?: string;
};

export function EstadoErro({
  titulo = "Não foi possível carregar",
  texto = "Confira a conexão e tente de novo.",
  aoTentar,
  hrefTentar,
  rotuloTentar = "Tentar de novo",
  className,
}: EstadoErroProps) {
  const temAcao = aoTentar || hrefTentar;
  return (
    <div
      role="status"
      className={clsx(
        "flex flex-col gap-3 rounded-14 border border-atencao-borda-forte bg-atencao-fundo px-4 py-4 text-atencao-claro-2 tablet:flex-row tablet:items-center tablet:gap-4 tablet:px-5",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Icone nome="alerta" tamanho={24} className="mt-0.5 text-atencao-claro" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-17 font-bold">{titulo}</p>
          {texto && <p className="text-15 text-atencao-claro-2">{texto}</p>}
        </div>
      </div>
      {temAcao && (
        <Botao
          variante="atencao"
          altura="toque"
          icone="atualizar"
          href={hrefTentar}
          onClick={aoTentar}
          className="w-full tablet:w-auto"
        >
          {rotuloTentar}
        </Botao>
      )}
    </div>
  );
}
