import clsx from "clsx";
import type { ReactNode } from "react";

// Moldes da galeria /dev/ui: uma seção por componente e uma "amostra" com legenda.

export function Secao({
  id,
  titulo,
  descricao,
  children,
}: {
  id: string;
  titulo: string;
  descricao?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className="flex scroll-mt-4 flex-col gap-4">
      <div className="flex flex-col gap-1 border-b border-borda-nav pb-2">
        <h2 id={`${id}-titulo`} className="font-cond text-28 font-extrabold leading-tight">
          {titulo}
        </h2>
        {descricao && <p className="text-15 text-texto-apoio">{descricao}</p>}
      </div>
      {children}
    </section>
  );
}

export function Amostra({
  legenda,
  children,
  className,
  alvoFixo,
}: {
  legenda: string;
  children: ReactNode;
  className?: string;
  /**
   * Amostra de altura fixa (40, 44…) que pode ficar abaixo do alvo mínimo da janela.
   * A conferência de larguras isenta [data-alvo-fixo] (tests/larguras/ui.larguras.ts).
   */
  alvoFixo?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-14 font-semibold text-texto-apoio">{legenda}</span>
      <div
        data-alvo-fixo={alvoFixo ? "" : undefined}
        className={clsx("flex min-w-0 flex-wrap items-center gap-3", className)}
      >
        {children}
      </div>
    </div>
  );
}

/** Contorno de foco do tema, para mostrar o estado "foco" sem precisar do teclado. */
export const FOCO_SIMULADO = "outline outline-[3px] outline-offset-2 outline-acao-claro-2";
/** Aparência do toque (encolhe e escurece). */
export const PRESSIONADO_SIMULADO = "scale-[.98] brightness-90";
