import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties, MouseEvent, ReactNode } from "react";

import { EFEITO_TOQUE } from "@/components/base/estilos";

// Tabela que vira cartão (SCRUM-27): uma marcação só. Do `corte` para cima é tabela com cabeçalho;
// abaixo, cada linha é um cartão com as MESMAS células reposicionadas por grid-template-areas,
// e o rótulo de cada coluna entra no cartão (na tabela ele fica só para o leitor de tela).
// Sem estado: funciona em Server Component; com `aoTocarLinha`, dentro de um Client Component.
//
// A chave de cada coluna vira o nome da área do grid: use letras, sem espaço nem hífen no começo.

export type CorteTabela = "tablet" | "largo" | "pc" | "posto";

export type ColunaTabela<L> = {
  /** Nome da área do grid (ex.: "nome"). */
  chave: string;
  /** Texto do cabeçalho e do rótulo no cartão (ex.: "Setor"). Sai em caixa alta. */
  titulo: string;
  /** Largura da coluna na tabela (valor de grid-template-columns). Padrão "minmax(0,1fr)". */
  largura?: string;
  celula: (linha: L) => ReactNode;
  /** Mostrar o rótulo dentro do cartão. Padrão true; false deixa só para o leitor de tela. */
  rotuloNoCartao?: boolean;
  /** Alinhamento da célula no cartão e na tabela. Padrão "inicio". */
  alinharCartao?: "inicio" | "fim";
  alinharTabela?: "inicio" | "fim";
  /** Classe a mais da célula (alinhamento por largura; use `!` para vencer o alinhamento padrão). */
  classeCelula?: string;
};

export type ArranjoCartao = {
  /** grid-template-columns do cartão, ex.: "minmax(0,1fr) auto". */
  colunas: string;
  /** Uma string por linha do cartão, com as chaves das colunas: ["nome situacao", "setor codigo"]. */
  areas: readonly string[];
};

export type TabelaCartoesProps<L> = {
  /** Nome da lista para leitor de tela (ex.: "Tablets"). */
  rotulo: string;
  colunas: readonly ColunaTabela<L>[];
  linhas: readonly L[];
  chaveDaLinha: (linha: L) => string;
  /** A partir de qual largura é tabela com cabeçalho. Padrão "tablet". */
  corte?: CorteTabela;
  /** Arranjo da linha abaixo do corte. */
  cartao: ArranjoCartao;
  /** Arranjo intermediário (ex.: Mesas: cartão de 4 colunas entre 768 e 1279). Tem que ser num corte menor que `corte`. */
  intermediario?: ArranjoCartao & { corte: Exclude<CorteTabela, "posto"> };
  /**
   * "linhas" (padrão): a lista inteira é um cartão e cada linha é uma faixa dentro dele (Admin › Tablets).
   * "cartoes": abaixo do corte cada linha é um cartão separado (Mesas).
   */
  forma?: "linhas" | "cartoes";
  /** Linha inteira vira link. */
  hrefDaLinha?: (linha: L) => string;
  /** Linha inteira vira botão (só em Client Component). */
  aoTocarLinha?: (linha: L, evento: MouseEvent<HTMLElement>) => void;
  /** Chave da linha selecionada: fundo cartao-selecionado e aria-pressed (botão) ou aria-current (link). */
  linhaSelecionada?: string | null;
  /** Classe a mais de uma linha (ex.: mesa pendente em âmbar; use `!` para vencer o fundo e a borda padrão). */
  classeDaLinha?: (linha: L) => string | undefined;
  /** Texto quando não há linhas. */
  vazio?: ReactNode;
  className?: string;
};

// Classes escritas por extenso para o Tailwind encontrar. As colunas e áreas chegam por variável CSS.
const POR_CORTE = {
  tablet: {
    tabela: "tablet:[grid-template-columns:var(--tc-t)] tablet:[grid-template-areas:var(--tc-at)] tablet:gap-x-[14px] tablet:gap-y-0",
    cabecalho: "hidden tablet:grid",
    rotulo: "tablet:sr-only",
    caixaCartoes: "tablet:gap-0 tablet:rounded-16 tablet:border tablet:border-borda tablet:bg-cartao tablet:px-5 tablet:pb-3 tablet:pt-1",
    linhaCartao: "tablet:my-1 tablet:rounded-12 tablet:border-2 tablet:py-0",
    linhaNaoSelecionada: "tablet:border-transparent tablet:bg-transparent",
    inicio: "tablet:justify-self-start tablet:items-start tablet:text-left",
    fim: "tablet:justify-self-end tablet:items-end tablet:text-right",
  },
  largo: {
    tabela: "largo:[grid-template-columns:var(--tc-t)] largo:[grid-template-areas:var(--tc-at)] largo:gap-x-[14px] largo:gap-y-0",
    cabecalho: "hidden largo:grid",
    rotulo: "largo:sr-only",
    caixaCartoes: "largo:gap-0 largo:rounded-16 largo:border largo:border-borda largo:bg-cartao largo:px-5 largo:pb-3 largo:pt-1",
    linhaCartao: "largo:my-1 largo:rounded-12 largo:border-2 largo:py-0",
    linhaNaoSelecionada: "largo:border-transparent largo:bg-transparent",
    inicio: "largo:justify-self-start largo:items-start largo:text-left",
    fim: "largo:justify-self-end largo:items-end largo:text-right",
  },
  pc: {
    tabela: "pc:[grid-template-columns:var(--tc-t)] pc:[grid-template-areas:var(--tc-at)] pc:gap-x-[14px] pc:gap-y-0",
    cabecalho: "hidden pc:grid",
    rotulo: "pc:sr-only",
    caixaCartoes: "pc:gap-0 pc:rounded-16 pc:border pc:border-borda pc:bg-cartao pc:px-5 pc:pb-3 pc:pt-1",
    linhaCartao: "pc:my-1 pc:rounded-12 pc:border-2 pc:py-0",
    linhaNaoSelecionada: "pc:border-transparent pc:bg-transparent",
    inicio: "pc:justify-self-start pc:items-start pc:text-left",
    fim: "pc:justify-self-end pc:items-end pc:text-right",
  },
  posto: {
    tabela: "posto:[grid-template-columns:var(--tc-t)] posto:[grid-template-areas:var(--tc-at)] posto:gap-x-[14px] posto:gap-y-0",
    cabecalho: "hidden posto:grid",
    rotulo: "posto:sr-only",
    caixaCartoes: "posto:gap-0 posto:rounded-16 posto:border posto:border-borda posto:bg-cartao posto:px-5 posto:pb-3 posto:pt-1",
    linhaCartao: "posto:my-1 posto:rounded-12 posto:border-2 posto:py-0",
    linhaNaoSelecionada: "posto:border-transparent posto:bg-transparent",
    inicio: "posto:justify-self-start posto:items-start posto:text-left",
    fim: "posto:justify-self-end posto:items-end posto:text-right",
  },
} as const satisfies Record<CorteTabela, Record<string, string>>;

const INTERMEDIARIO = {
  tablet: "tablet:[grid-template-columns:var(--tc-ci)] tablet:[grid-template-areas:var(--tc-ai)]",
  largo: "largo:[grid-template-columns:var(--tc-ci)] largo:[grid-template-areas:var(--tc-ai)]",
  pc: "pc:[grid-template-columns:var(--tc-ci)] pc:[grid-template-areas:var(--tc-ai)]",
} as const;

const areasCss = (areas: readonly string[]) => areas.map((linha) => `"${linha}"`).join(" ");

const ROTULO = "text-14 font-bold uppercase tracking-[.08em] text-texto-apoio";

export function TabelaCartoes<L>({
  rotulo,
  colunas,
  linhas,
  chaveDaLinha,
  corte = "tablet",
  cartao,
  intermediario,
  forma = "linhas",
  hrefDaLinha,
  aoTocarLinha,
  linhaSelecionada,
  classeDaLinha,
  vazio,
  className,
}: TabelaCartoesProps<L>) {
  const c = POR_CORTE[corte];
  const variaveis = {
    "--tc-c": cartao.colunas,
    "--tc-a": areasCss(cartao.areas),
    "--tc-t": colunas.map((coluna) => coluna.largura ?? "minmax(0,1fr)").join(" "),
    "--tc-at": `"${colunas.map((coluna) => coluna.chave).join(" ")}"`,
    ...(intermediario && {
      "--tc-ci": intermediario.colunas,
      "--tc-ai": areasCss(intermediario.areas),
    }),
  } as CSSProperties;

  // Sem `display`: a linha soma "grid" e o cabeçalho, "hidden <corte>:grid".
  const grade = clsx(
    "[grid-template-columns:var(--tc-c)] [grid-template-areas:var(--tc-a)] gap-x-3 gap-y-1.5",
    intermediario && INTERMEDIARIO[intermediario.corte],
    c.tabela,
  );

  const emLinhas = forma === "linhas";

  return (
    <div style={variaveis} className={clsx("w-full min-w-0", className)}>
      <div
        className={clsx(
          "flex flex-col",
          emLinhas
            ? "rounded-16 border border-borda bg-cartao px-3 pb-2 pt-1 tablet:px-5"
            : clsx("gap-2", c.caixaCartoes),
        )}
      >
        {/* Cabeçalho visual: o leitor de tela recebe o rótulo dentro de cada célula. */}
        <div
          aria-hidden="true"
          className={clsx(
            grade,
            c.cabecalho,
            "items-end border-b border-borda px-[14px] py-3.5",
          )}
        >
          {colunas.map((coluna) => (
            <span
              key={coluna.chave}
              style={{ gridArea: coluna.chave }}
              className={clsx(ROTULO, coluna.alinharTabela === "fim" && "text-right")}
            >
              {coluna.titulo}
            </span>
          ))}
        </div>

        {linhas.length === 0 ? (
          <div className="px-3 py-6 text-center text-16 text-texto-apoio">{vazio ?? "Nada por aqui."}</div>
        ) : (
          <ul aria-label={rotulo} className="flex flex-col">
            {linhas.map((linha) => {
              const chave = chaveDaLinha(linha);
              const selecionada = linhaSelecionada === chave;
              const href = hrefDaLinha?.(linha);
              const tocavel = Boolean(href || aoTocarLinha);

              const classes = clsx(
                grade,
                "grid w-full min-h-[68px] items-center rounded-12 border-2 px-3 py-3 text-left text-17 text-texto",
                emLinhas ? "my-1" : clsx("mb-2 last:mb-0", c.linhaCartao),
                selecionada
                  ? "border-acao-selecao bg-cartao-selecionado"
                  : emLinhas
                    ? "border-transparent"
                    : clsx("border-borda bg-cartao", c.linhaNaoSelecionada),
                tocavel && !selecionada && "hover:bg-cartao-hover",
                tocavel && EFEITO_TOQUE,
                classeDaLinha?.(linha),
              );

              const celulas = colunas.map((coluna) => (
                <span
                  key={coluna.chave}
                  style={{ gridArea: coluna.chave }}
                  className={clsx(
                    "flex min-w-0 flex-col gap-0.5",
                    coluna.alinharCartao === "fim"
                      ? "items-end justify-self-end text-right"
                      : "items-start justify-self-start",
                    c[coluna.alinharTabela ?? "inicio"],
                    coluna.classeCelula,
                  )}
                >
                  <span
                    className={clsx(
                      coluna.rotuloNoCartao === false ? "sr-only" : clsx(ROTULO, c.rotulo),
                    )}
                  >
                    {coluna.titulo}
                  </span>
                  <span className="min-w-0 max-w-full">{coluna.celula(linha)}</span>
                </span>
              ));

              let conteudo: ReactNode;
              if (href) {
                conteudo = (
                  <Link href={href} aria-current={selecionada ? "true" : undefined} className={classes}>
                    {celulas}
                  </Link>
                );
              } else if (aoTocarLinha) {
                conteudo = (
                  <button
                    type="button"
                    aria-pressed={selecionada}
                    onClick={(evento) => aoTocarLinha(linha, evento)}
                    className={classes}
                  >
                    {celulas}
                  </button>
                );
              } else {
                conteudo = <div className={classes}>{celulas}</div>;
              }

              return <li key={chave}>{conteudo}</li>;
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
