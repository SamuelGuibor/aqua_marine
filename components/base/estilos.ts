// Classes repetidas pelos componentes de base (só strings: o Tailwind as encontra aqui).

/** Toque encolhe para .98 e escurece; hover clareia. O movimento some com prefers-reduced-motion (globals.css). */
export const EFEITO_TOQUE =
  "touch-manipulation [-webkit-tap-highlight-color:transparent] transition-[transform,filter,background-color,border-color] duration-100 ease-out " +
  "hover:brightness-110 active:scale-[.98] active:brightness-90 " +
  "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100 disabled:active:scale-100 disabled:active:brightness-100 " +
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-40";

/** Alturas fixas que as telas usam; "toque" é a regra 48/44/40 por largura (h-toque). */
export type Altura = 40 | 44 | 48 | 52 | 56 | 60 | 64 | 68 | 72 | "toque";

export const ALTURA_MINIMA: Record<Altura, string> = {
  40: "min-h-[40px]",
  44: "min-h-[44px]",
  48: "min-h-[48px]",
  52: "min-h-[52px]",
  56: "min-h-[56px]",
  60: "min-h-[60px]",
  64: "min-h-[64px]",
  68: "min-h-[68px]",
  72: "min-h-[72px]",
  toque: "h-toque",
};

/** Largura mínima igual à altura, para botão só com ícone. */
export const LARGURA_QUADRADA: Record<Altura, string> = {
  40: "min-w-[40px]",
  44: "min-w-[44px]",
  48: "min-w-[48px]",
  52: "min-w-[52px]",
  56: "min-w-[56px]",
  60: "min-w-[60px]",
  64: "min-w-[64px]",
  68: "min-w-[68px]",
  72: "min-w-[72px]",
  toque: "min-w-[48px] tablet:min-w-[44px] pc:min-w-[40px] tablet:toque:min-w-[44px]",
};

/** Altura exata da caixa do campo (o campo não cresce com o conteúdo). */
export const ALTURA_FIXA: Record<Altura, string> = {
  40: "h-[40px]",
  44: "h-[44px]",
  48: "h-[48px]",
  52: "h-[52px]",
  56: "h-[56px]",
  60: "h-[60px]",
  64: "h-[64px]",
  68: "h-[68px]",
  72: "h-[72px]",
  toque: "h-[48px] tablet:h-[44px] pc:h-[40px] tablet:toque:h-[44px]",
};

export type TamanhoTexto = 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 24;

export const TEXTO: Record<TamanhoTexto, string> = {
  14: "text-14",
  15: "text-15",
  16: "text-16",
  17: "text-17",
  18: "text-18",
  19: "text-19",
  20: "text-20",
  21: "text-21",
  22: "text-22",
  24: "text-24",
};

/** Fonte padrão para cada altura (quem quiser outra passa `texto`). */
export function textoDaAltura(altura: Altura): TamanhoTexto {
  if (altura === "toque" || altura <= 48) return 16;
  if (altura <= 56) return 17;
  if (altura <= 64) return 19;
  return 21;
}
