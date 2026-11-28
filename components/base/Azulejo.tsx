import clsx from "clsx";
import type { ReactNode } from "react";

// Caixa de rótulo + valor dentro dos cartões (lote, dia, resumos).

export type TomAzulejo = "neutro" | "boa" | "atencao" | "perda" | "setor";

const TOM_VALOR: Record<TomAzulejo, string> = {
  neutro: "text-texto",
  boa: "text-boa-claro",
  atencao: "text-atencao-claro",
  perda: "text-perda-claro",
  // Cor do setor da tela (variável --setor).
  setor: "text-setor",
};

const TAMANHO_VALOR = {
  20: "text-20",
  24: "text-24",
  26: "text-26",
  28: "text-28",
  30: "text-30",
} as const;

export type AzulejoProps = {
  rotulo: ReactNode;
  valor: ReactNode;
  tom?: TomAzulejo;
  /** Linha pequena embaixo do valor. */
  nota?: ReactNode;
  /** Fonte do valor (padrão 24). */
  tamanhoValor?: keyof typeof TAMANHO_VALOR;
  className?: string;
};

export function Azulejo({
  rotulo,
  valor,
  tom = "neutro",
  nota,
  tamanhoValor = 24,
  className,
}: AzulejoProps) {
  return (
    <div
      className={clsx(
        "flex min-w-0 flex-col justify-center gap-0.5 rounded-12 border border-fundo-trilho bg-azulejo px-3 py-2",
        className,
      )}
    >
      <span className="truncate text-14 font-semibold text-texto-apoio">{rotulo}</span>
      <span
        className={clsx(
          "font-cond font-extrabold leading-none",
          TAMANHO_VALOR[tamanhoValor],
          TOM_VALOR[tom],
        )}
      >
        {valor}
      </span>
      {nota && <span className="text-14 text-texto-apoio">{nota}</span>}
    </div>
  );
}

type Colunas = 1 | 2 | 3 | 4 | 5 | 6 | 7;

// Escritas por extenso para o Tailwind encontrar cada classe.
const COLUNAS = {
  base: { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4", 5: "grid-cols-5", 6: "grid-cols-6", 7: "grid-cols-7" },
  tablet: { 1: "tablet:grid-cols-1", 2: "tablet:grid-cols-2", 3: "tablet:grid-cols-3", 4: "tablet:grid-cols-4", 5: "tablet:grid-cols-5", 6: "tablet:grid-cols-6", 7: "tablet:grid-cols-7" },
  largo: { 1: "largo:grid-cols-1", 2: "largo:grid-cols-2", 3: "largo:grid-cols-3", 4: "largo:grid-cols-4", 5: "largo:grid-cols-5", 6: "largo:grid-cols-6", 7: "largo:grid-cols-7" },
  pc: { 1: "pc:grid-cols-1", 2: "pc:grid-cols-2", 3: "pc:grid-cols-3", 4: "pc:grid-cols-4", 5: "pc:grid-cols-5", 6: "pc:grid-cols-6", 7: "pc:grid-cols-7" },
  posto: { 1: "posto:grid-cols-1", 2: "posto:grid-cols-2", 3: "posto:grid-cols-3", 4: "posto:grid-cols-4", 5: "posto:grid-cols-5", 6: "posto:grid-cols-6", 7: "posto:grid-cols-7" },
} as const satisfies Record<string, Record<Colunas, string>>;

export type ColunasPorFaixa = {
  base: Colunas;
  tablet?: Colunas;
  largo?: Colunas;
  pc?: Colunas;
  posto?: Colunas;
};

export type GradeAzulejosProps = {
  /** Colunas por faixa, celular primeiro: { base: 2, largo: 3 } = 2×3 no celular e no tablet em pé, 3 colunas de 1024 para cima. */
  colunas: ColunasPorFaixa;
  children: ReactNode;
  className?: string;
};

export function GradeAzulejos({ colunas, children, className }: GradeAzulejosProps) {
  return (
    <div
      className={clsx(
        "grid gap-2",
        COLUNAS.base[colunas.base],
        colunas.tablet && COLUNAS.tablet[colunas.tablet],
        colunas.largo && COLUNAS.largo[colunas.largo],
        colunas.pc && COLUNAS.pc[colunas.pc],
        colunas.posto && COLUNAS.posto[colunas.posto],
        className,
      )}
    >
      {children}
    </div>
  );
}
