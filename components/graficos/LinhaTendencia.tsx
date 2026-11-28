import clsx from "clsx";

import { centroDaColuna, maiorValor, posicao, tetoDoEixo } from "@/lib/graficos/escala";
import { cores } from "@/lib/tema/tokens";

import { MEDIDAS_PORTE, type PorteBarras } from "./BarrasPorDia";

// Linha de tendência de poucos pontos (SCRUM-28). Server Component, sem JavaScript.
// Ex.: perdas por dia de 4,1% a 10,0% com média 5,34%. Rótulo de número só no primeiro e no último
// ponto; o último ponto é maior. O eixo vai de 0 ao teto arredondado com 25% de folga (lugar do rótulo).
// Com o mesmo `porte` da BarrasPorDia logo acima, os pontos caem no meio de cada barra (mesma margem).
// A linha é SVG com viewBox 0..100 esticado (traço sem distorção); os pontos e rótulos são HTML
// posicionados em %, para continuarem redondos em qualquer largura.

export type PontoTendencia = {
  id: string;
  valor: number;
  /** "4,1%". Mostrado no primeiro e no último ponto e lido pelo leitor de tela. */
  texto: string;
  /** Dia do ponto, para o leitor de tela: "03/11". */
  rotulo?: string;
};

export type LinhaTendenciaProps = {
  pontos: PontoTendencia[];
  /** Média do período: linha tracejada com o texto na margem direita ("média 5,34%"). */
  media?: { valor: number; texto: string };
  /** Ponto destacado (dia tocado no gráfico de cima). */
  selecionado?: string | null;
  /** Descrição completa para leitor de tela, ex.: "Perdas por dia subindo de 4,1% em 03/11 para 10,0% em 09/11; média 5,34%". */
  rotulo: string;
  /** Teto do eixo; padrão tetoDoEixo(maior valor, folga 25%). */
  teto?: number;
  porte?: PorteBarras;
  /** Cor da linha, valor CSS. Padrão cores.perda.linha. */
  cor?: string;
  className?: string;
};

export function LinhaTendencia({
  pontos,
  media,
  selecionado,
  rotulo,
  teto,
  porte = "desempenho",
  cor = cores.perda.linha,
  className,
}: LinhaTendenciaProps) {
  const t = teto ?? tetoDoEixo(maiorValor([...pontos.map((p) => p.valor), media?.valor ?? 0]), { folga: 0.25 });
  const n = pontos.length;
  const xy = pontos.map((p, i) => ({ ...p, x: centroDaColuna(i, n), y: 100 - posicao(p.valor, t) }));
  const yMedia = media ? 100 - posicao(media.valor, t) : null;
  const margem = MEDIDAS_PORTE[porte].eixo;

  return (
    <div className={clsx("w-full min-w-0 pt-5", className)}>
      <div
        role="img"
        aria-label={rotulo}
        className={clsx("relative h-[90px] border-b border-borda-controle tablet:h-[110px]", margem)}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          {yMedia !== null && (
            <line
              x1="0"
              x2="100"
              y1={yMedia}
              y2={yMedia}
              stroke={cores.texto.apoio}
              strokeWidth={1.5}
              strokeDasharray="6 5"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <polyline
            points={xy.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ")}
            fill="none"
            stroke={cor}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {media && yMedia !== null && (
          <span
            aria-hidden="true"
            className="absolute -right-[70px] w-[66px] -translate-y-1/2 text-14 leading-[18px] text-texto-apoio tablet:-right-[84px] tablet:w-20"
            style={{ top: `${yMedia}%` }}
          >
            {media.texto}
          </span>
        )}
        {xy.map((p, i) => {
          const ultimo = i === n - 1;
          return (
            <i
              key={p.id}
              aria-hidden="true"
              className={clsx(
                "absolute rounded-full border-2 border-cartao",
                ultimo ? "-ml-[7px] -mt-[7px] size-[14px]" : "-ml-[5px] -mt-[5px] size-2.5",
                selecionado === p.id && "shadow-[0_0_0_4px_theme(colors.perda.halo)]",
              )}
              style={{ left: `${p.x}%`, top: `${p.y}%`, background: ultimo ? cores.perda["claro-2"] : cor }}
            />
          );
        })}
        {xy
          .filter((_, i) => i === 0 || i === n - 1)
          .map((p) => (
            <span
              key={`rotulo-${p.id}`}
              aria-hidden="true"
              className="absolute -translate-x-1/2 -translate-y-[160%] whitespace-nowrap font-cond text-16 font-extrabold text-perda-claro tablet:text-18"
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            >
              {p.texto}
            </span>
          ))}
      </div>
    </div>
  );
}
