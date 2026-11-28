import clsx from "clsx";

import { type TomPausa, NOME_PAUSA, fundoDaPausa } from "@/lib/graficos/cores";
import { posicaoEntre } from "@/lib/graficos/escala";

// Linha do tempo das pausas do dia (SCRUM-28). Server Component, sem JavaScript.
// Uma trilha por setor (verde-escuro = produzindo) com um bloco por pausa, posicionado pela hora,
// na cor da categoria; "Sem motivo" sai em âmbar listrado. Do tablet para cima o nome fica ao lado
// (160 px) e a trilha tem 40 px de altura; no celular o nome vai acima da trilha.
// A legenda escreve o nome de cada categoria usada e o aria-label lista as pausas com hora e duração.

export type BlocoPausa = {
  /** "08:12". */
  inicio: string;
  /** "08:31"; null = ainda pausado (vai até `fim` do gráfico). */
  fim: string | null;
  tom: TomPausa;
  /** Nome da categoria; padrão o nome do tom ("Manutenção"). */
  categoria?: string;
};

export type TrilhaSetor = {
  id: string;
  /** "Injetora". */
  nome: string;
  /** Cor do quadradinho do setor, valor CSS. */
  cor: string;
  blocos: BlocoPausa[];
  /** Trilha esmaecida pelo filtro de setor. */
  esmaecida?: boolean;
};

export type TrilhasDoDiaProps = {
  /** Início do eixo: "07:00". */
  inicio: string;
  /** Fim do eixo (agora ou fim do expediente): "09:49". */
  fim: string;
  trilhas: TrilhaSetor[];
  /** Horas marcadas entre o início e o fim; padrão cada hora cheia. */
  marcas?: string[];
  /** Começo do aria-label: "Hoje". */
  rotulo?: string;
  /** Mostra a legenda (produzindo + categorias usadas). Padrão true. */
  legenda?: boolean;
  className?: string;
};

/** "08:12" → 492. */
export function minutosDoDia(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function duracao(minutos: number): string {
  const total = Math.max(0, Math.round(minutos));
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

function horasCheias(inicio: number, fim: number): string[] {
  const lista: string[] = [];
  for (let m = Math.floor(inicio / 60) * 60 + 60; m < fim; m += 60) {
    lista.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:00`);
  }
  return lista;
}

export function TrilhasDoDia({ inicio, fim, trilhas, marcas, rotulo = "Linha do tempo", legenda = true, className }: TrilhasDoDiaProps) {
  const t0 = minutosDoDia(inicio);
  const t1 = minutosDoDia(fim);
  const pos = (hora: number) => posicaoEntre(hora, t0, t1);
  const meio = marcas ?? horasCheias(t0, t1);

  const descricao = `${rotulo}, ${inicio} a ${fim}. ${trilhas
    .map((tr) => {
      const itens = tr.blocos.map((b) => {
        const dur = minutosDoDia(b.fim ?? fim) - minutosDoDia(b.inicio);
        return `${b.inicio} ${duracao(dur)} ${b.categoria ?? NOME_PAUSA[b.tom]}${b.fim === null ? " (em andamento)" : ""}`;
      });
      return `${tr.nome}: ${itens.length ? itens.join(", ") : "sem paradas"}`;
    })
    .join(". ")}.`;

  const usados = Array.from(new Set(trilhas.flatMap((tr) => tr.blocos.map((b) => b.tom))));
  const nomeUsado = (tom: TomPausa) =>
    trilhas.flatMap((tr) => tr.blocos).find((b) => b.tom === tom)?.categoria ?? NOME_PAUSA[tom];

  return (
    <div className={clsx("flex w-full min-w-0 flex-col gap-3", className)}>
      <div role="img" aria-label={descricao} className="flex min-w-0 flex-col gap-[10px]">
        {trilhas.map((tr) => (
          <div
            key={tr.id}
            aria-hidden="true"
            className={clsx(
              "grid grid-cols-[minmax(0,1fr)] gap-1.5 tablet:grid-cols-[160px_minmax(0,1fr)] tablet:items-center tablet:gap-3",
              tr.esmaecida && "opacity-35",
            )}
          >
            <span className="inline-flex min-w-0 items-center gap-2 text-15 font-semibold">
              <i className="inline-block size-2.5 shrink-0 rounded-3" style={{ background: tr.cor }} />
              <span className="min-w-0 truncate">{tr.nome}</span>
            </span>
            <span className="relative block h-10 overflow-hidden rounded-10 bg-boa-trilho">
              {tr.blocos.map((b, i) => {
                const ini = minutosDoDia(b.inicio);
                const fimB = minutosDoDia(b.fim ?? fim);
                const esquerda = pos(ini);
                return (
                  <i
                    key={`${b.inicio}-${i}`}
                    className="absolute inset-y-0 block min-w-1 rounded-4"
                    style={{ left: `${esquerda}%`, width: `${Math.max(0, pos(fimB) - esquerda)}%`, background: fundoDaPausa(b.tom) }}
                  />
                );
              })}
            </span>
          </div>
        ))}
        <div aria-hidden="true" className="grid grid-cols-[minmax(0,1fr)] tablet:grid-cols-[160px_minmax(0,1fr)] tablet:gap-3">
          <span className="hidden tablet:block" />
          <span className="relative block h-5">
            <span className="absolute left-0 top-0 whitespace-nowrap text-14 text-texto-apoio">{inicio}</span>
            {meio.map((h) => (
              <span
                key={h}
                className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-14 text-texto-apoio"
                style={{ left: `${pos(minutosDoDia(h))}%` }}
              >
                {h}
              </span>
            ))}
            <span className="absolute right-0 top-0 whitespace-nowrap text-14 font-bold text-texto">{fim}</span>
          </span>
        </div>
      </div>
      {legenda && (
        <span aria-hidden="true" className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-14 text-texto-apoio">
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block size-2.5 rounded-3 border border-boa-borda bg-boa-trilho" />
            produzindo
          </span>
          {usados.map((tom) => (
            <span key={tom} className="inline-flex items-center gap-1.5">
              <i className="inline-block size-2.5 rounded-3" style={{ background: fundoDaPausa(tom) }} />
              {nomeUsado(tom)}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
