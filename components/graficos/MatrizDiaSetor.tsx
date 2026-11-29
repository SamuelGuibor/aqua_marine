"use client";

import clsx from "clsx";
import { type CSSProperties, Fragment } from "react";

import { Icone } from "@/components/base/Icone";
import { formatarNumero, formatarPct } from "@/lib/formatar";

// Matriz dia × setor dos registros (SCRUM-28) · Client Component (cada célula é um botão).
// Do tablet para cima: uma linha por setor e uma coluna por dia (nome em 128 px no tablet, 170 no PC;
// célula ≥ 72, número 26). No celular: invertida, uma linha por dia com uma célula por setor
// (58 px + colunas; célula ≥ 60, número 22). Os dois blocos estão no HTML e o CSS mostra um só
// (o outro fica display:none); nenhum `id` se repete.
// Tom da célula: verde (≥ 100% da meta), âmbar (abaixo), tracejada (sem dados). O % vai escrito,
// e a origem (tablet ou RH) tem ícone e entra no aria-label.
// Tocar avisa `aoAbrir(setor, dia)`; abrir o registro é do SCRUM-73.

export type SetorMatriz = {
  id: string;
  /** "Injetora". */
  nome: string;
  /** Nome curto do cabeçalho invertido (celular): "Teste & Emb.". Padrão `nome`. */
  curto?: string;
  /** Unidade contada, abaixo do nome: "placas boas". */
  unidade?: string;
  /** Cor do quadradinho, valor CSS. */
  cor: string;
};

export type DiaMatriz = {
  id: string;
  /** "09/11". */
  dia: string;
  /** "seg". */
  semana?: string;
  /** Nome longo para o leitor de tela: "segunda". Padrão `semana`. */
  semanaLonga?: string;
};

export type OrigemRegistro = "tablet" | "rh";

export type CelulaMatriz = {
  valor: number;
  /** % da meta do dia (0 a qualquer valor). */
  pctMeta?: number | null;
  origem?: OrigemRegistro | null;
};

export type MatrizDiaSetorProps = {
  setores: SetorMatriz[];
  dias: DiaMatriz[];
  /** Células por chave `${setor}:${dia}`; ausente ou null = sem dados. Use chaveCelula(). */
  celulas: Record<string, CelulaMatriz | null | undefined>;
  /** Nome do grupo para o leitor de tela: "Registros por dia e setor". */
  rotulo: string;
  /** Unidade lida no aria-label: "placas". */
  unidade?: string;
  /** Célula destacada (`${setor}:${dia}`). */
  selecionada?: string | null;
  /** Setores esmaecidos pelo filtro (ids). */
  esmaecidos?: string[];
  /** Células esmaecidas pelo filtro (chaves `${setor}:${dia}`), além dos setores. */
  esmaecidas?: string[];
  /** Como a origem RH é lida no `aria-label` (padrão "lançado pelo RH"; Desempenho: "lançado pela Administração"). */
  textoOrigemRh?: string;
  aoAbrir?: (setor: string, dia: string) => void;
  className?: string;
};

export function chaveCelula(setor: string, dia: string): string {
  return `${setor}:${dia}`;
}

const ORIGEM: Record<OrigemRegistro, { texto: string; icone: "tablet" | "escudo" }> = {
  tablet: { texto: "lançado pelo tablet", icone: "tablet" },
  rh: { texto: "lançado pelo RH", icone: "escudo" },
};

type Tom = "ok" | "baixo" | "vazio";

function tomDa(c: CelulaMatriz | null | undefined): Tom {
  if (!c) return "vazio";
  if (c.pctMeta === null || c.pctMeta === undefined) return "ok";
  return c.pctMeta >= 100 ? "ok" : "baixo";
}

const TOM: Record<Tom, string> = {
  ok: "border-boa-borda-celula bg-boa-fundo",
  baixo: "border-atencao-borda bg-atencao-fundo",
  vazio: "items-center border-dashed border-borda-controle bg-fundo",
};

export function MatrizDiaSetor({
  setores,
  dias,
  celulas,
  rotulo,
  unidade,
  selecionada,
  esmaecidos = [],
  esmaecidas = [],
  textoOrigemRh,
  aoAbrir,
  className,
}: MatrizDiaSetorProps) {
  function rotuloCelula(s: SetorMatriz, d: DiaMatriz, c: CelulaMatriz | null | undefined): string {
    const semana = d.semanaLonga ?? d.semana;
    const quando = semana ? `${d.dia} ${semana}` : d.dia;
    if (!c) return `${s.nome}, ${quando}: sem dados. Abrir registro.`;
    const partes = [`${formatarNumero(c.valor)}${unidade ? ` ${unidade}` : ""}`];
    if (c.pctMeta !== null && c.pctMeta !== undefined) {
      partes.push(`${formatarPct(c.pctMeta, 0)} da meta${c.pctMeta >= 100 ? "" : ", abaixo"}`);
    }
    if (c.origem) partes.push(c.origem === "rh" && textoOrigemRh ? textoOrigemRh : ORIGEM[c.origem].texto);
    return `${s.nome}, ${quando}: ${partes.join(", ")}. Abrir registro.`;
  }

  function celula(s: SetorMatriz, d: DiaMatriz) {
    const chave = chaveCelula(s.id, d.id);
    const c = celulas[chave];
    const tom = tomDa(c);
    return (
      <button
        key={chave}
        type="button"
        aria-label={rotuloCelula(s, d, c)}
        aria-pressed={selecionada !== undefined ? selecionada === chave : undefined}
        onClick={() => aoAbrir?.(s.id, d.id)}
        className={clsx(
          "relative flex min-h-[60px] min-w-0 flex-col items-start justify-center gap-1 rounded-12 border px-2.5 py-2 text-left transition-opacity duration-150",
          "hover:border-acao-selecao tablet:min-h-[72px] tablet:px-3 tablet:py-2.5",
          "aria-pressed:border-acao-selecao aria-pressed:shadow-[0_0_0_2px_theme(colors.acao.selecao)]",
          TOM[tom],
          (esmaecidos.includes(s.id) || esmaecidas.includes(chave)) && "opacity-30",
        )}
      >
        {c ? (
          <>
            <span className="font-cond text-22 font-extrabold leading-none text-texto tablet:text-26">{formatarNumero(c.valor)}</span>
            {c.pctMeta !== null && c.pctMeta !== undefined && (
              <span className={clsx("text-14 font-bold", tom === "ok" ? "text-boa-claro" : "text-atencao-claro")}>
                {formatarPct(c.pctMeta, 0)}
              </span>
            )}
            {c.origem && (
              <Icone
                nome={ORIGEM[c.origem].icone}
                tamanho={16}
                className="absolute right-[7px] top-[7px] size-[14px] text-texto-apoio tablet:right-[9px] tablet:top-[9px] tablet:size-4"
              />
            )}
          </>
        ) : (
          <span className="font-cond text-18 font-extrabold leading-none text-texto-apoio">—</span>
        )}
      </button>
    );
  }

  const porDia: CSSProperties = { "--n": dias.length } as CSSProperties;
  const porSetor: CSSProperties = { "--n": setores.length } as CSSProperties;

  return (
    <div role="group" aria-label={rotulo} className={clsx("w-full min-w-0", className)}>
      {/* Tablet e PC: setor × dia. */}
      <div
        className="hidden gap-2 tablet:grid tablet:grid-cols-[128px_repeat(var(--n),minmax(0,1fr))] pc:grid-cols-[170px_repeat(var(--n),minmax(0,1fr))]"
        style={porDia}
      >
        <span aria-hidden="true" />
        {dias.map((d) => (
          <span key={d.id} aria-hidden="true" className="flex flex-col items-center justify-end gap-0.5 pb-0.5 text-14 text-texto-apoio">
            <b className="text-16 text-texto-2">{d.dia}</b>
            {d.semana && <span>{d.semana}</span>}
          </span>
        ))}
        {setores.map((s) => (
          <Fragment key={s.id}>
            <span
              aria-hidden="true"
              className={clsx("flex min-w-0 flex-col justify-center gap-0.5", esmaecidos.includes(s.id) && "opacity-35")}
            >
              <span className="inline-flex items-center gap-2 text-16 font-bold">
                <i className="inline-block size-2.5 shrink-0 rounded-3" style={{ background: s.cor }} />
                <span className="min-w-0 truncate">{s.nome}</span>
              </span>
              {s.unidade && <span className="pl-[18px] text-14 text-texto-apoio">{s.unidade}</span>}
            </span>
            {dias.map((d) => celula(s, d))}
          </Fragment>
        ))}
      </div>

      {/* Celular: invertida, uma linha por dia. */}
      <div className="grid grid-cols-[58px_repeat(var(--n),minmax(0,1fr))] gap-2 tablet:hidden" style={porSetor}>
        <span aria-hidden="true" />
        {setores.map((s) => (
          <span
            key={s.id}
            aria-hidden="true"
            className="flex flex-col items-center justify-end gap-1 text-center text-14 font-bold text-texto-2"
          >
            <i className="inline-block size-2.5 shrink-0 rounded-3" style={{ background: s.cor }} />
            {s.curto ?? s.nome}
          </span>
        ))}
        {dias.map((d) => (
          <Fragment key={d.id}>
            <span aria-hidden="true" className="flex flex-col justify-center gap-0.5 text-14 text-texto-apoio">
              <b className="text-16 text-texto">{d.dia}</b>
              {d.semana && <span>{d.semana}</span>}
            </span>
            {setores.map((s) => celula(s, d))}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** Legenda da matriz: na meta, abaixo, sem dados, tablet, RH. */
export function LegendaMatriz({ className, nomeRh = "RH" }: { className?: string; nomeRh?: string }) {
  return (
    <span className={clsx("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-14 text-texto-apoio", className)}>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className="inline-block size-2.5 rounded-3 bg-boa" />
        na meta
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className="inline-block size-2.5 rounded-3 bg-atencao" />
        abaixo
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className="inline-block size-3 rounded-3 border border-dashed border-texto-icone-fraco" />
        sem dados
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Icone nome="tablet" tamanho={16} />
        tablet
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Icone nome="escudo" tamanho={16} />
        {nomeRh}
      </span>
    </span>
  );
}
