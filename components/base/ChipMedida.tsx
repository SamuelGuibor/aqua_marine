import clsx from "clsx";
import type { ReactNode } from "react";

import { formatarMedida } from "@/lib/formatar";

export type TomChip = "neutro" | "mon" | "acao";

const TOM: Record<TomChip, string> = {
  neutro: "border-transparent bg-azulejo-botao text-texto-2",
  mon: "border-transparent bg-setor-mon-fundo text-setor-mon-claro-2",
  acao: "border-borda-acao bg-cartao-selecionado text-acao-claro-2",
};

export type ChipMedidaProps = {
  /** Metros: 2, 3, 4 ou 5. */
  medida: number;
  /** "curta" = "3 m"; "longa" = "3 m · 1,5 m²". Padrão "curta". */
  forma?: "curta" | "longa";
  /** Depois da medida, ex.: 76 ou "15 pacotes". */
  extra?: ReactNode;
  /** Tracejado, "sem 3 m" (ou `textoVazio`). */
  vazio?: boolean;
  textoVazio?: string;
  tom?: TomChip;
  className?: string;
};

export function ChipMedida({
  medida,
  forma = "curta",
  extra,
  vazio,
  textoVazio,
  tom = "neutro",
  className,
}: ChipMedidaProps) {
  const rotulo = formatarMedida(medida, forma);
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-14 font-bold leading-tight",
        vazio
          ? "border-dashed border-borda-forte bg-transparent text-texto-apoio"
          : TOM[tom],
        className,
      )}
    >
      {vazio ? (
        (textoVazio ?? `sem ${formatarMedida(medida, "curta")}`)
      ) : (
        <>
          <span>{rotulo}</span>
          {extra !== undefined && extra !== null && (
            <span className="font-semibold opacity-90">{extra}</span>
          )}
        </>
      )}
    </span>
  );
}
