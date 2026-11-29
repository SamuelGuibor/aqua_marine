import clsx from "clsx";
import type { ReactNode } from "react";

import { BarraProgresso } from "@/components/graficos/BarraProgresso";

// Peças dos históricos (SCRUM-63): o meio da linha do dia, as métricas, os cartões do resumo e os quadros do detalhe.
// Sem estado: a vista de cada setor monta com elas o conteúdo que a casca (`HistoricoSetor`) recebe.

/** Cor do texto de um rótulo ou valor (tokens do protótipo). */
export type Tom = "neutro" | "texto" | "boa" | "perda" | "acao" | "acao-claro" | "atencao" | "setor";

export const COR_DO_TOM: Record<Tom, string> = {
  neutro: "text-texto-2",
  texto: "text-texto",
  boa: "text-boa-claro",
  perda: "text-perda-claro",
  acao: "text-acao-claro",
  "acao-claro": "text-acao-claro-2",
  atencao: "text-atencao-claro",
  // A cor clara do setor da tela (definida pela casca em --setor-claro).
  setor: "text-[color:var(--setor-claro)]",
};

export type CartaoDoResumo = { rotulo: string; valor: string; nota: string; tom: Tom; tomNota?: Tom };

/** Um cartão do resumo do período: rótulo colorido (14), valor (30) e nota (14). */
export function CartaoResumo({ rotulo, valor, nota, tom, tomNota }: CartaoDoResumo) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-14 border border-borda bg-cartao px-3.5 py-3">
      <span className={clsx("truncate text-14 font-semibold", COR_DO_TOM[tom])}>{rotulo}</span>
      <b className="whitespace-nowrap font-cond text-30 font-extrabold leading-[1.05]">{valor}</b>
      <small className={clsx("truncate text-14", tomNota ? COR_DO_TOM[tomNota] : "text-texto-apoio")}>{nota}</small>
    </div>
  );
}

export type TomDoChip = "medida-inj" | "medida-mon" | "medida-tes" | "origem" | "atencao" | "perda";

const CHIP: Record<TomDoChip, string> = {
  "medida-inj": "bg-azulejo-botao text-acao-claro-2",
  "medida-mon": "bg-setor-mon-fundo text-setor-mon-claro-3",
  "medida-tes": "bg-setor-tes-fundo text-setor-tes-claro",
  origem: "bg-fundo text-texto-apoio",
  atencao: "bg-atencao-fundo text-atencao-claro",
  perda: "bg-perda-fundo-chip text-perda-claro",
};

export type ChipDoDia = { texto: string; tom: TomDoChip };

export type MeioDaLinhaProps = {
  horario: { texto: string; tom: "acao" | "atencao" | "perda" };
  titulo: string;
  meta: { pctBarra: number | null; texto: string; batida: boolean; rotulo: string };
  chips: ChipDoDia[];
};

/** Horário, título, barra da meta (200×8; largura toda no celular) e etiquetas. */
export function MeioDaLinha({ horario, titulo, meta, chips }: MeioDaLinhaProps) {
  return (
    <>
      <span className={clsx("text-15", COR_DO_TOM[horario.tom])}>{horario.texto}</span>
      <span className="text-17 font-bold tablet:text-19">{titulo}</span>
      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <BarraProgresso pct={meta.pctBarra} cor="bg-setor" rotulo={meta.rotulo} className="basis-full tablet:w-[200px] tablet:shrink-0 tablet:basis-auto" />
        <span className={clsx("text-14 font-bold", meta.batida ? "text-boa-claro" : "text-texto-2")}>{meta.texto}</span>
      </span>
      {chips.length > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <span key={c.texto} className={clsx("whitespace-nowrap rounded-full px-2.5 py-0.5 text-14 font-bold", CHIP[c.tom])}>
              {c.texto}
            </span>
          ))}
        </span>
      )}
    </>
  );
}

export type Metrica = { rotulo: string; valor: string; tom: Tom };

/** As métricas da linha (valor 26): à direita na faixa larga, distribuídas na 2ª fileira abaixo de 1024. */
export function Metricas({ itens }: { itens: Metrica[] }) {
  return (
    <>
      {itens.map((m) => (
        <span key={m.rotulo} className="flex min-w-0 flex-col items-start gap-0.5 largo:min-w-[76px] largo:items-end">
          <span className="whitespace-nowrap text-14 text-texto-apoio">{m.rotulo}</span>
          <b className={clsx("whitespace-nowrap font-cond text-26 font-extrabold leading-none", COR_DO_TOM[m.tom])}>{m.valor}</b>
        </span>
      ))}
    </>
  );
}

/** Cartão do detalhe (operadora, medida, defeitos, tempo): nome (18), valor (26) e linhas (15). */
export function CartaoDetalhe({
  nome,
  valor,
  tom,
  linhas,
}: {
  nome: string;
  valor: string;
  tom: Tom;
  linhas: { rotulo: string; valor: string }[];
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-12 border border-fundo-trilho bg-fundo px-3.5 py-3">
      <div className="flex min-w-0 items-baseline justify-between gap-2.5">
        <span className="truncate text-18 font-bold">{nome}</span>
        <b className={clsx("shrink-0 font-cond text-26 font-extrabold leading-none", COR_DO_TOM[tom])}>{valor}</b>
      </div>
      {linhas.map((l) => (
        <div key={l.rotulo} className="flex justify-between gap-2.5 text-15 text-texto-2">
          <span className="min-w-0">{l.rotulo}</span>
          <b className="whitespace-nowrap">{l.valor}</b>
        </div>
      ))}
    </div>
  );
}

/** Grade dos cartões do detalhe: 1 coluna no celular, 2 do tablet, 3 a partir de 1200. */
export function GradeDetalhe({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-2 tablet:grid-cols-2 pc:grid-cols-3">{children}</div>;
}

/** Nota do detalhe (14, cinza). */
export function NotaDetalhe({ children }: { children: ReactNode }) {
  return <p className="text-14 text-texto-apoio">{children}</p>;
}
