import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";

import { formatarPct } from "@/lib/formatar";
import { posicao } from "@/lib/graficos/escala";
import { cores } from "@/lib/tema/tokens";

// Anel da meta (SCRUM-28). Server Component, sem JavaScript.
//
// Assinatura:
//   <AnelMeta
//     pct={28}                         // % pronto (quem chama calcula; no Teste do Agora é a aprovação)
//     rotulo="Injetora: 76 de 270, 28% da meta"   // aria-label completo
//     cor="var(--setor)"               // valor CSS (padrão var(--setor)); ex. COR_SETOR.inj
//     trilho={cores.fundo.trilho}      // valor CSS do resto do anel (Montagem: cores.setor.mon.fundo)
//     espessura={0.11}                 // fração do diâmetro (Setores/Agora 0,11; Montagem 0,077)
//     tamanho={128}                    // px fixo, OU className com o tamanho por corte:
//     className="size-[96px] tablet:size-[120px] posto:size-[128px]"
//     legenda="da meta"                // linha de baixo do texto padrão (opcional)
//     centro={<…/>}                    // troca o miolo inteiro (Montagem: "153 / de 270 · 57%")
//   />
//
// - Preenchimento = min(100, pct) em conic-gradient a partir do topo; 143% enche o anel uma vez e o texto
//   diz "143%". 0% (ou null) mostra só o trilho; null escreve "—".
// - O furo é uma máscara: o anel fica transparente no meio e serve em qualquer fundo de cartão.
// - O texto padrão cresce com o anel (25% da largura, nunca abaixo de 14 px).
// - O miolo é enfeite para o leitor de tela: o `rotulo` precisa trazer os números.

export type AnelMetaProps = {
  /** Percentual (0 a qualquer valor). O preenchimento trava em 100; o texto não. */
  pct: number | null;
  /** Descrição completa para leitor de tela, com os números. */
  rotulo: string;
  /** Cor do preenchimento, valor CSS. Padrão "var(--setor)". */
  cor?: string;
  /** Cor do trilho, valor CSS. Padrão cores.fundo.trilho (#1C2738). */
  trilho?: string;
  /** Espessura como fração do diâmetro (0,05 a 0,4). Padrão 0,11. */
  espessura?: number;
  /** Lado em px. Sem ele, o tamanho vem do className (ex.: size-[96px] tablet:size-[120px]). */
  tamanho?: number;
  /** Texto pequeno abaixo do %, ex.: "da meta". */
  legenda?: string;
  /** Miolo próprio no lugar do % padrão. */
  centro?: ReactNode;
  /** Casas do % padrão (padrão 0: "28%"; 1 para "86,3%"). */
  casas?: number;
  className?: string;
};

export function AnelMeta({
  pct,
  rotulo,
  cor = "var(--setor)",
  trilho = cores.fundo.trilho,
  espessura = 0.11,
  tamanho,
  legenda,
  centro,
  casas = 0,
  className,
}: AnelMetaProps) {
  const cheio = posicao(pct, 100);
  // Raio do furo em % do raio externo (farthest-side): espessura 0,11 do diâmetro = 22% do raio.
  const furo = (1 - 2 * Math.min(0.4, Math.max(0.05, espessura))) * 100;
  const furoTxt = furo.toFixed(2);
  const mascara = `radial-gradient(farthest-side, transparent calc(${furoTxt}% - 0.5px), #000 ${furoTxt}%)`;
  const estilo: CSSProperties = tamanho ? { width: tamanho, height: tamanho } : {};

  return (
    <div
      role="img"
      aria-label={rotulo}
      className={clsx("relative shrink-0 rounded-full [container-type:inline-size]", className)}
      style={estilo}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 rounded-full"
        style={{
          background: `conic-gradient(${cor} ${cheio}%, ${trilho} 0)`,
          WebkitMaskImage: mascara,
          maskImage: mascara,
        }}
      />
      <span
        aria-hidden="true"
        className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 text-center"
      >
        {centro ?? (
          <>
            <span className="font-cond text-[length:max(14px,25cqw)] font-extrabold leading-none text-texto">
              {formatarPct(pct, casas)}
            </span>
            {legenda && <span className="text-14 leading-tight text-texto-apoio">{legenda}</span>}
          </>
        )}
      </span>
    </div>
  );
}
