import clsx from "clsx";
import Link from "next/link";

import { ALTURA_MINIMA, EFEITO_TOQUE } from "./estilos";

// Grupo de opções em que só uma vale, gravada num parâmetro da URL.
// Cada opção é um <Link replace>: funciona sem JavaScript e o "voltar" não passa por cada troca.
// Server Component. A tela lê o parâmetro (searchParams) e passa `valor` e `parametrosAtuais`.

export type OpcaoSegmentado = {
  valor: string;
  texto: string;
  /** Texto completo para leitor de tela e dica (ex.: "Últimos 7 dias"). */
  titulo?: string;
};

export type SegmentadoProps = {
  /** Nome do grupo (aria-label). */
  rotulo: string;
  opcoes: readonly OpcaoSegmentado[];
  /** Opção ativa. */
  valor: string;
  /** Nome do parâmetro na URL, ex.: "medida". */
  parametro: string;
  /** Caminho da tela, ex.: "/fabrica/injetora/historico". */
  caminho: string;
  /** Os outros parâmetros da URL, que continuam como estão. */
  parametrosAtuais?: Record<string, string | string[] | undefined>;
  /** Opção que não vai para a URL (ex.: "todas"). */
  valorPadrao?: string;
  altura?: 40 | 44 | 48 | "toque";
  /** Ocupa a largura toda, botões de largura igual. */
  larguraTotal?: boolean;
  /** Fonte das opções (padrão 15; os Históricos usam 16). */
  texto?: 15 | 16;
  /** "compacto": respiro lateral de 6 px no celular (5 medidas cabem em 390), 16 do tablet para cima. */
  espaco?: "normal" | "compacto";
  className?: string;
};

function hrefDaOpcao(
  caminho: string,
  parametro: string,
  valor: string,
  valorPadrao: string | undefined,
  atuais: SegmentadoProps["parametrosAtuais"] = {},
): string {
  const busca = new URLSearchParams();
  for (const [chave, v] of Object.entries(atuais)) {
    if (chave === parametro || v === undefined) continue;
    for (const item of Array.isArray(v) ? v : [v]) busca.append(chave, item);
  }
  if (valor !== valorPadrao) busca.set(parametro, valor);
  const texto = busca.toString();
  return texto ? `${caminho}?${texto}` : caminho;
}

export function Segmentado({
  rotulo,
  opcoes,
  valor,
  parametro,
  caminho,
  parametrosAtuais,
  valorPadrao,
  altura = "toque",
  larguraTotal,
  texto = 15,
  espaco = "normal",
  className,
}: SegmentadoProps) {
  return (
    <div
      role="group"
      aria-label={rotulo}
      className={clsx(
        "gap-1 overflow-x-auto rounded-12 border border-borda-controle bg-fundo p-1 [scrollbar-width:none]",
        larguraTotal ? "flex w-full" : "inline-flex max-w-full",
        className,
      )}
    >
      {opcoes.map((opcao) => {
        const ativa = opcao.valor === valor;
        return (
          <Link
            key={opcao.valor}
            href={hrefDaOpcao(caminho, parametro, opcao.valor, valorPadrao, parametrosAtuais)}
            replace
            scroll={false}
            aria-current={ativa ? "true" : undefined}
            aria-label={opcao.titulo}
            title={opcao.titulo}
            className={clsx(
              "inline-flex min-w-[52px] items-center justify-center whitespace-nowrap rounded-10 font-semibold",
              texto === 16 ? "text-16" : "text-15",
              espaco === "compacto" ? "px-1.5 tablet:px-4" : "px-4",
              ALTURA_MINIMA[altura],
              larguraTotal ? "flex-1" : "shrink-0",
              ativa
                ? "bg-acao font-bold text-texto-branco"
                : "text-texto-2 hover:bg-azulejo-botao",
              EFEITO_TOQUE,
            )}
          >
            {opcao.texto}
          </Link>
        );
      })}
    </div>
  );
}
