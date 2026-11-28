import clsx from "clsx";

import { formatarNumero } from "@/lib/formatar";
import { maiorValor, posicao } from "@/lib/graficos/escala";
import { cores } from "@/lib/tema/tokens";

// Ranking em barras horizontais (SCRUM-28). Este arquivo é Server Component (sem 'use client'):
// a versão só de leitura sai daqui. A versão tocável (linha selecionada, aviso ao tocar) é
// BarrasHorizontaisTocaveis, que reaproveita as peças daqui.
//
// Arranjos (colunas do protótipo):
// - "composicao" (Desempenho): nome · barra · valor · extra = 62·1fr·50·84 no celular, 76·1fr·56·92 do tablet para cima.
// - "pausas" (tempo por motivo): 180·1fr·64·76 do tablet para cima; 2 linhas por item no celular.
// - "operadoras" (Agora): nome · barra (+ aviso) · valor = 72·1fr·44.

export type ArranjoBarras = "composicao" | "pausas" | "operadoras";

export type LinhaBarra = {
  id: string;
  /** Primeira coluna: "3 m", "Maiara", "Manutenção". */
  nome: string;
  /** Comprimento da barra (contra `maximo`). */
  valor: number;
  /** Valor mostrado; padrão: `valor` formatado ("1.504"). */
  texto?: string;
  /** Última coluna: "170 · 6,8%", "2 paradas", "27%". No arranjo "operadoras" vai ao lado da barra. */
  extra?: string;
  /** Tom do extra: "apoio" (padrão), "perda" ou "atencao". */
  tomExtra?: "apoio" | "perda" | "atencao";
  /** Fundo CSS da barra (cor ou listra). Padrão cores.texto["barra-neutra"]. */
  cor?: string;
  /** Mostra o quadradinho da cor antes do nome (setores, motivos). */
  marca?: boolean;
  /** Descrição da linha para leitor de tela. Padrão: "nome: texto, extra". */
  rotulo?: string;
};

export type BarrasHorizontaisProps = {
  linhas: LinhaBarra[];
  /** Título do conjunto para o leitor de tela, ex.: "Composição por medida". As linhas entram depois. */
  rotulo: string;
  arranjo?: ArranjoBarras;
  /** Valor da barra cheia. Padrão: o maior valor das linhas. */
  maximo?: number;
  /** Linha destacada (só visual nesta versão; a tocável cuida da seleção). */
  selecionada?: string | null;
  className?: string;
};

const GRADE: Record<ArranjoBarras, string> = {
  composicao:
    "grid min-h-8 grid-cols-[62px_minmax(0,1fr)_50px_84px] items-center gap-2 tablet:grid-cols-[76px_minmax(0,1fr)_56px_92px] tablet:gap-[10px]",
  pausas:
    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-[10px] gap-y-1 px-2 py-1.5 [grid-template-areas:'n_v'_'t_q'] " +
    "tablet:min-h-[46px] tablet:grid-cols-[180px_minmax(0,1fr)_64px_76px] tablet:gap-3 tablet:py-0 tablet:[grid-template-areas:none]",
  operadoras: "grid min-h-[30px] grid-cols-[72px_minmax(0,1fr)_44px] items-center gap-[10px]",
};

const AREA = {
  nome: "[grid-area:n] tablet:[grid-area:auto]",
  trilho: "[grid-area:t] tablet:[grid-area:auto]",
  valor: "[grid-area:v] tablet:[grid-area:auto]",
  extra: "[grid-area:q] tablet:[grid-area:auto]",
};

const TOM_EXTRA = {
  apoio: "text-texto-apoio",
  perda: "text-perda-claro",
  atencao: "text-atencao-claro",
} as const;

/** "nome: texto, extra" — o rótulo padrão de uma linha. */
export function rotuloDaLinha(linha: LinhaBarra): string {
  const texto = linha.texto ?? formatarNumero(linha.valor);
  return linha.rotulo ?? `${linha.nome}: ${texto}${linha.extra ? `, ${linha.extra}` : ""}`;
}

/** Classes da linha (grade do arranjo). Usado também pela versão tocável. */
export function classesDaLinha(arranjo: ArranjoBarras): string {
  return GRADE[arranjo];
}

/** O miolo de uma linha: nome, trilho, valor e extra. Sem estado: serve no servidor e no cliente. */
export function ConteudoLinhaBarra({ linha, arranjo, maximo }: { linha: LinhaBarra; arranjo: ArranjoBarras; maximo: number }) {
  const pausas = arranjo === "pausas";
  const cor = linha.cor ?? cores.texto["barra-neutra"];
  const trilho = (
    <span
      className={clsx(
        "block min-w-0 flex-1 overflow-hidden rounded-full bg-fundo-trilho",
        arranjo === "composicao" ? "h-3" : "h-[14px]",
        pausas && AREA.trilho,
      )}
    >
      <i className="block h-full rounded-full" style={{ width: `${posicao(linha.valor, maximo)}%`, background: cor }} />
    </span>
  );
  return (
    <>
      <span
        className={clsx(
          "inline-flex min-w-0 items-center gap-1.5 overflow-hidden text-ellipsis whitespace-nowrap",
          arranjo === "operadoras" ? "text-16 font-bold" : pausas ? "gap-2 text-15 font-semibold" : "text-15 font-bold",
          pausas && AREA.nome,
        )}
      >
        {linha.marca && <i className={clsx("inline-block shrink-0", pausas ? "size-3 rounded-3" : "size-2.5 rounded-3")} style={{ background: cor }} />}
        <span className="min-w-0 overflow-hidden text-ellipsis">{linha.nome}</span>
      </span>
      {arranjo === "operadoras" ? (
        <span className="flex min-w-0 items-center gap-2">
          {trilho}
          {linha.extra && (
            <span className={clsx("whitespace-nowrap text-14 font-bold", TOM_EXTRA[linha.tomExtra ?? "atencao"])}>{linha.extra}</span>
          )}
        </span>
      ) : (
        trilho
      )}
      <b
        className={clsx(
          "text-right font-cond font-extrabold leading-none text-texto",
          arranjo === "operadoras" ? "text-22" : "text-20",
          pausas && AREA.valor,
        )}
      >
        {linha.texto ?? formatarNumero(linha.valor)}
      </b>
      {arranjo !== "operadoras" && (
        <span
          className={clsx(
            "whitespace-nowrap text-right text-14",
            TOM_EXTRA[linha.tomExtra ?? "apoio"],
            pausas && clsx(AREA.extra, "tablet:text-left"),
          )}
        >
          {linha.extra ?? ""}
        </span>
      )}
    </>
  );
}

export function BarrasHorizontais({ linhas, rotulo, arranjo = "composicao", maximo, selecionada, className }: BarrasHorizontaisProps) {
  const teto = maximo ?? maiorValor(linhas.map((l) => l.valor));
  const descricao = `${rotulo}. ${linhas.map(rotuloDaLinha).join("; ")}.`;
  return (
    <div role="img" aria-label={descricao} className={clsx("flex w-full min-w-0 flex-col", arranjo === "composicao" ? "gap-1.5" : "gap-1", className)}>
      {linhas.map((l) => (
        <div
          key={l.id}
          aria-hidden="true"
          className={clsx(
            classesDaLinha(arranjo),
            "rounded-10",
            selecionada && (l.id === selecionada ? "bg-cartao-selecionado" : "opacity-35"),
          )}
        >
          <ConteudoLinhaBarra linha={l} arranjo={arranjo} maximo={teto} />
        </div>
      ))}
    </div>
  );
}
