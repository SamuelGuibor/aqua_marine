// Cores dos gráficos (SCRUM-28), tiradas de lib/tema/tokens. Valores CSS prontos para `background`,
// `conic-gradient` e SVG: o mesmo token serve para a classe do Tailwind e para o gráfico.

import { cores } from "@/lib/tema/tokens";

/** Cor de cada setor como valor CSS (a classe equivalente é bg-setor-inj etc.). */
export const COR_SETOR = {
  inj: cores.setor.inj.DEFAULT,
  mon: cores.setor.mon.DEFAULT,
  tes: cores.setor.tes.DEFAULT,
} as const;

/** Tom de categoria de pausa (cores.pausa). "sem" é a listra âmbar de "Sem motivo". */
export type TomPausa = "manutencao" | "material" | "troca" | "refeicao" | "energia" | "pessoas" | "outro" | "sem";

/** Listra âmbar de "Sem motivo", a mesma do protótipo. */
export const LISTRA_SEM_MOTIVO = `repeating-linear-gradient(135deg, ${cores.pausa.sem} 0 4px, ${cores.pausa["sem-listra"]} 4px 8px)`;

/** Fundo CSS da categoria de pausa (cor lisa ou a listra de "Sem motivo"). */
export function fundoDaPausa(tom: TomPausa): string {
  return tom === "sem" ? LISTRA_SEM_MOTIVO : cores.pausa[tom];
}

/** Nome padrão de cada categoria, para legenda e leitor de tela. */
export const NOME_PAUSA: Record<TomPausa, string> = {
  manutencao: "Manutenção",
  material: "Falta de material",
  troca: "Troca de medida",
  refeicao: "Refeição",
  energia: "Energia, ar ou água",
  pessoas: "Pessoas",
  outro: "Outro",
  sem: "Sem motivo",
};

/**
 * Fundo de uma barra "parcial" (hoje, ainda em andamento): a cor da barra com listras do fundo da tela por cima.
 * Não é cor nova: é a própria cor com o fundo (`cores.fundo`) a 35% em listras de 45°.
 */
export function fundoParcial(cor: string): string {
  return `repeating-linear-gradient(45deg, transparent 0 6px, rgba(10,14,21,.35) 6px 12px), ${cor}`;
}
