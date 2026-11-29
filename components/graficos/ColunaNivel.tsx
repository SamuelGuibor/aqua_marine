import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { Icone, type NomeIcone } from "@/components/base/Icone";
import { formatarNumero } from "@/lib/formatar";
import { maiorValor, marcas, posicao, tetoDoEixo } from "@/lib/graficos/escala";
import { cores } from "@/lib/tema/tokens";

// Nível de estoque por medida (SCRUM-28). Server Component, sem JavaScript.
// Do tablet para cima: colunas com caixa de 200 px, eixo à esquerda, marca do mínimo (tracejado) e
// parte reservada no topo do preenchimento. No celular vira barras horizontais (linha de 52, trilho de 16).
// Os dois blocos estão no HTML e o CSS mostra um só (o outro fica display:none); nenhum `id` se repete.
// A situação vai em palavra ("OK", "Baixo", "sem dados"), não só em cor.
// Com `href`, cada medida vira link (ex.: filtrar a medida na própria tela, pela URL).

export type SituacaoNivel = "ok" | "baixa" | "sem-dados";

export type NivelMedida = {
  id: string;
  /** "3 m". */
  nome: string;
  /** "1,5 m²". */
  apoio?: string;
  /** Total em estoque (inclui o reservado). null = sem dados. */
  valor: number | null;
  /** Mínimo da medida: marca tracejada. */
  minimo?: number | null;
  /** Parte do valor reservada para OPs: topo do preenchimento, em outro tom. */
  reservado?: number | null;
  situacao: SituacaoNivel;
  /** Texto da pílula; padrão "OK", "Baixo", "sem dados". */
  textoSituacao?: string;
  /** aria-label da medida; padrão "3 m: 384 pacotes, situação OK". */
  rotulo?: string;
  href?: string;
  /** Número escrito em cima (padrão `valor`): Pedidos mostra o disponível sobre a coluna do físico. */
  numero?: number | null;
};

export type ColunaNivelProps = {
  itens: NivelMedida[];
  /** Nome do gráfico para o leitor de tela: "Estoque por medida". */
  rotulo: string;
  /** "pacotes". */
  unidade?: string;
  /** Topo do eixo; padrão tetoDoEixo(maior valor ou mínimo). */
  teto?: number;
  /** Divisões do eixo (padrão 5: linhas a cada 40 px na caixa de 200). */
  divisoes?: number;
  /** Medida destacada (contorno azul). */
  selecionada?: string | null;
  /** Com `aoTocar`, cada medida vira botão (`aria-pressed` na selecionada), num Client Component. */
  aoTocar?: (id: string) => void;
  /** Com uma medida selecionada, as outras ficam esmaecidas (opacidade .35). */
  esmaecerOutras?: boolean;
  /** Fundo CSS do disponível. Padrão cores.setor.tes.DEFAULT. */
  cor?: string;
  /** Fundo CSS do reservado. Padrão cores.setor.tes.reservado. */
  corReservado?: string;
  className?: string;
};

const SITUACAO: Record<SituacaoNivel, { texto: string; classe: string; icone: NomeIcone | null }> = {
  ok: { texto: "OK", classe: "bg-boa-fundo text-boa-claro", icone: "check" },
  baixa: { texto: "Baixo", classe: "bg-atencao-fundo text-atencao-claro", icone: "alerta" },
  "sem-dados": { texto: "sem dados", classe: "bg-fundo-trilho text-texto-3", icone: null },
};

function Pilula({ item }: { item: NivelMedida }) {
  const s = SITUACAO[item.situacao];
  return (
    <span
      className={clsx(
        "inline-flex min-h-[26px] max-w-full items-center justify-center gap-1 self-center rounded-13 px-[9px] py-[3px] text-center text-14 font-bold leading-tight",
        s.classe,
      )}
    >
      {s.icone && <Icone nome={s.icone} tamanho={15} />}
      {item.textoSituacao ?? s.texto}
    </span>
  );
}

function rotuloPadrao(item: NivelMedida, unidade?: string): string {
  const u = unidade ? ` ${unidade}` : "";
  if (item.valor === null) return `${item.nome}${item.apoio ? ` · ${item.apoio}` : ""}: sem dados`;
  const partes = [`${formatarNumero(item.valor)}${u}`];
  if (item.reservado) partes.push(`${formatarNumero(item.reservado)} reservados`);
  if (item.minimo !== null && item.minimo !== undefined) partes.push(`mínimo ${formatarNumero(item.minimo)}`);
  partes.push(`situação ${item.textoSituacao ?? SITUACAO[item.situacao].texto}`);
  return `${item.nome}${item.apoio ? ` · ${item.apoio}` : ""}: ${partes.join(", ")}`;
}

/** Medida como link (com href) ou como bloco simples. */
function Envoltorio({
  item,
  rotulo,
  className,
  children,
  aoTocar,
  selecionada,
}: {
  item: NivelMedida;
  rotulo: string;
  className: string;
  children: ReactNode;
  aoTocar?: (id: string) => void;
  selecionada?: boolean;
}) {
  if (aoTocar) {
    return (
      <button type="button" aria-label={rotulo} aria-pressed={Boolean(selecionada)} onClick={() => aoTocar(item.id)} className={className}>
        {children}
      </button>
    );
  }
  if (item.href) {
    return (
      <Link href={item.href} aria-label={rotulo} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <div role="img" aria-label={rotulo} className={className}>
      {children}
    </div>
  );
}

/** Preenchimento (disponível + reservado no topo) e marca do mínimo, em % do teto. */
function Preenchimento({
  item,
  teto,
  cor,
  corReservado,
  vertical,
}: {
  item: NivelMedida;
  teto: number;
  cor: string;
  corReservado: string;
  vertical: boolean;
}) {
  if (item.valor === null) return null;
  const total = posicao(item.valor, teto);
  const reservado = Math.min(total, posicao(item.reservado ?? 0, teto));
  const lado = vertical ? "height" : "width";
  const base: CSSProperties = vertical ? { left: 0, right: 0, bottom: 0 } : { top: 0, bottom: 0, left: 0 };
  const topoReservado: CSSProperties = vertical
    ? { left: 0, right: 0, bottom: `${total - reservado}%` }
    : { top: 0, bottom: 0, left: `${total - reservado}%` };
  return (
    <>
      <i aria-hidden="true" className="absolute" style={{ ...base, [lado]: `${total}%`, background: cor }} />
      {reservado > 0 && (
        <i aria-hidden="true" className="absolute" style={{ ...topoReservado, [lado]: `${reservado}%`, background: corReservado }} />
      )}
      {item.minimo !== null && item.minimo !== undefined && (
        <i
          aria-hidden="true"
          className={clsx("absolute border-dashed border-texto", vertical ? "inset-x-0 h-0 border-t-2" : "inset-y-0 w-0 border-l-2")}
          style={vertical ? { bottom: `${posicao(item.minimo, teto)}%` } : { left: `${posicao(item.minimo, teto)}%` }}
        />
      )}
    </>
  );
}

export function ColunaNivel({
  itens,
  rotulo,
  unidade,
  teto,
  divisoes = 5,
  selecionada,
  aoTocar,
  esmaecerOutras = false,
  cor = cores.setor.tes.DEFAULT,
  corReservado = cores.setor.tes.reservado,
  className,
}: ColunaNivelProps) {
  const t = teto ?? tetoDoEixo(maiorValor(itens.flatMap((i) => [i.valor, i.minimo])));
  const eixo = marcas(t, divisoes);
  const colunas: CSSProperties = { gridTemplateColumns: `var(--eixo) repeat(${Math.max(1, itens.length)}, minmax(0, 1fr))` };
  // Linha de grade a cada divisão: caixa de 200 px ÷ 5 = 40 px.
  const grade = `repeating-linear-gradient(to top, ${cores.fundo.DEFAULT} 0, ${cores.fundo.DEFAULT} calc(${100 / divisoes}% - 1px), ${cores.fundo.trilho} calc(${100 / divisoes}% - 1px), ${cores.fundo.trilho} ${100 / divisoes}%)`;

  return (
    <div className={clsx("w-full min-w-0", className)}>
      <p className="sr-only">{rotulo}</p>
      {/* Do tablet para cima: colunas com eixo. */}
      <div
        className="hidden gap-2 [--eixo:34px] tablet:grid tablet:gap-[14px] tablet:[--eixo:40px] pc:gap-2 pc:[--eixo:34px]"
        style={colunas}
      >
        <div aria-hidden="true" className="relative mt-[34px] h-[200px]">
          {eixo.map((v) => (
            <span
              key={v}
              className="absolute right-0.5 translate-y-1/2 text-14 text-texto-apoio"
              style={{ bottom: `${posicao(v, t)}%` }}
            >
              {formatarNumero(v)}
            </span>
          ))}
        </div>
        {itens.map((item) => {
          const r = item.rotulo ?? rotuloPadrao(item, unidade);
          const vazio = item.valor === null;
          return (
            <Envoltorio
              key={item.id}
              item={item}
              rotulo={r}
              aoTocar={aoTocar}
              selecionada={selecionada === item.id}
              className={clsx(
                "flex min-w-0 flex-col items-stretch gap-2 rounded-10 text-center transition-opacity",
                esmaecerOutras && selecionada && selecionada !== item.id && "opacity-35",
              )}
            >
              <span
                aria-hidden="true"
                className={clsx(
                  "flex h-[26px] items-end justify-center font-cond font-extrabold leading-none",
                  vazio ? "text-18 text-texto-apoio" : "text-26 text-texto",
                )}
              >
                {vazio ? "—" : formatarNumero(item.numero ?? (item.valor as number))}
              </span>
              <span
                aria-hidden="true"
                className={clsx(
                  "relative block h-[200px] overflow-hidden rounded-10 border",
                  vazio ? "border-dashed border-borda-controle bg-fundo" : "border-borda",
                  selecionada === item.id && "border-acao-selecao shadow-[0_0_0_2px_theme(colors.acao.selecao)]",
                )}
                style={vazio ? undefined : { background: grade }}
              >
                <Preenchimento item={item} teto={t} cor={cor} corReservado={corReservado} vertical />
              </span>
              <span aria-hidden="true" className="flex flex-col items-center gap-0.5">
                <b className="text-16">{item.nome}</b>
                {item.apoio && <span className="text-14 text-texto-apoio">{item.apoio}</span>}
              </span>
              <span aria-hidden="true" className="flex justify-center">
                <Pilula item={item} />
              </span>
            </Envoltorio>
          );
        })}
      </div>

      {/* Celular: barras horizontais. */}
      <div className="flex flex-col gap-1.5 tablet:hidden">
        {itens.map((item) => {
          const r = item.rotulo ?? rotuloPadrao(item, unidade);
          const vazio = item.valor === null;
          return (
            <Envoltorio
              key={item.id}
              item={item}
              rotulo={r}
              aoTocar={aoTocar}
              selecionada={selecionada === item.id}
              className={clsx(
                "grid min-h-[52px] grid-cols-[62px_minmax(0,1fr)_48px_auto] items-center gap-[10px] rounded-10 text-left transition-opacity",
                esmaecerOutras && selecionada && selecionada !== item.id && "opacity-35",
              )}
            >
              <span aria-hidden="true" className="flex min-w-0 flex-col">
                <b className="text-16">{item.nome}</b>
                {item.apoio && <span className="text-14 text-texto-apoio">{item.apoio}</span>}
              </span>
              <span
                aria-hidden="true"
                className={clsx(
                  "relative block h-4 overflow-hidden rounded-full",
                  vazio ? "border border-dashed border-borda-controle" : "bg-fundo-trilho",
                  selecionada === item.id && "shadow-[0_0_0_2px_theme(colors.acao.selecao)]",
                )}
              >
                <Preenchimento item={item} teto={t} cor={cor} corReservado={corReservado} vertical={false} />
              </span>
              <b
                aria-hidden="true"
                className={clsx(
                  "text-right font-cond font-extrabold leading-none",
                  vazio ? "text-16 text-texto-apoio" : "text-22 text-texto",
                )}
              >
                {vazio ? "—" : formatarNumero(item.numero ?? (item.valor as number))}
              </b>
              <span aria-hidden="true">
                <Pilula item={item} />
              </span>
            </Envoltorio>
          );
        })}
      </div>
    </div>
  );
}

/** Legenda do nível: disponível, reservado e mínimo. */
export function LegendaNivel({
  cor = cores.setor.tes.DEFAULT,
  corReservado = cores.setor.tes.reservado,
  className,
}: {
  cor?: string;
  corReservado?: string;
  className?: string;
}) {
  return (
    <span className={clsx("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-14 text-texto-apoio", className)}>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className="inline-block size-2.5 rounded-3" style={{ background: cor }} />
        disponível
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className="inline-block size-2.5 rounded-3" style={{ background: corReservado }} />
        reservado
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i aria-hidden="true" className="inline-block w-4 border-t-2 border-dashed border-texto" />
        mínimo
      </span>
    </span>
  );
}
