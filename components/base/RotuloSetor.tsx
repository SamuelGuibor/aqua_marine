import clsx from "clsx";

import type { SetorId } from "@/lib/dominio/tablets";

// Quadradinho na cor do setor + nome. Teste e Embalagem são um setor só.

export const NOME_SETOR: Record<SetorId, string> = {
  inj: "Injetora",
  mon: "Montagem",
  tes: "Teste & Embalagem",
};

export const NOME_CURTO_SETOR: Record<SetorId, string> = {
  inj: "Injetora",
  mon: "Montagem",
  tes: "Teste & Emb.",
};

const COR: Record<SetorId, { quadrado: string; texto: string }> = {
  inj: { quadrado: "bg-setor-inj", texto: "text-setor-inj-claro" },
  mon: { quadrado: "bg-setor-mon", texto: "text-setor-mon-claro" },
  tes: { quadrado: "bg-setor-tes", texto: "text-setor-tes-claro" },
};

const TAMANHO = {
  14: "text-14",
  15: "text-15",
  16: "text-16",
  17: "text-17",
  18: "text-18",
  19: "text-19",
  20: "text-20",
} as const;

export type RotuloSetorProps = {
  setor: SetorId;
  /** "Teste & Emb." no lugar de "Teste & Embalagem". */
  curto?: boolean;
  /** Texto depois do nome, ex.: "Produção de placas". */
  sufixo?: string;
  /** Classes do sufixo (ex.: `hidden posto:inline`, para esconder abaixo de 1280). */
  classeSufixo?: string;
  tamanho?: keyof typeof TAMANHO;
  /** Sobretítulo: caixa alta, negrito, espaçado, na cor clara do setor. */
  caixaAlta?: boolean;
  quadrado?: 10 | 12;
  className?: string;
};

export function RotuloSetor({
  setor,
  curto,
  sufixo,
  classeSufixo,
  tamanho = 16,
  caixaAlta,
  quadrado = 10,
  className,
}: RotuloSetorProps) {
  const nome = (curto ? NOME_CURTO_SETOR : NOME_SETOR)[setor];
  return (
    <span
      title={curto ? NOME_SETOR[setor] : undefined}
      className={clsx(
        "inline-flex min-w-0 items-center gap-2",
        TAMANHO[tamanho],
        caixaAlta && clsx("font-bold uppercase tracking-[.12em]", COR[setor].texto),
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={clsx(
          "shrink-0 rounded-3",
          quadrado === 12 ? "h-3 w-3" : "h-2.5 w-2.5",
          COR[setor].quadrado,
        )}
      />
      <span className="min-w-0">
        {nome}
        {sufixo && <span className={classeSufixo}>{` · ${sufixo}`}</span>}
      </span>
    </span>
  );
}
