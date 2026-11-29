import clsx from "clsx";
import type { ReactNode } from "react";

// Faixa "Registrar" das telas de operador (SCRUM-49, reusada no Teste em SCRUM-56), em três áreas:
// principal (`+ Placa boa` / `+ Pacote`), secundários (placa de 1 ciclo e cabeça vazia / defeitos) e apoio
// (perdas ou placas por pacote e estoque, mais o "Último registro").
// - celular: 1 coluna, altura automática;
// - tablet em pé (768): primeiro bloco da tela; linha 1 = principal | secundários com
//   `clamp(220px, 24dvh, 300px)`; linha 2 = o apoio nas 2 colunas, com o "Último registro" na coluna da direita;
// - posto (1280): embaixo dos cartões, 260 px fixos, `1fr 292 440` (Injetora) ou `1fr 320 400` (Teste).

export type ColunasDoTeclado = "injetora" | "teste";

const GRADE: Record<ColunasDoTeclado, string> = {
  injetora: "tablet:grid-cols-[minmax(0,1fr)_260px] posto:grid-cols-[minmax(0,1fr)_292px_440px]",
  teste: "tablet:grid-cols-[minmax(0,1fr)_300px] posto:grid-cols-[minmax(0,1fr)_320px_400px]",
};

const APOIO: Record<ColunasDoTeclado, string> = {
  injetora: "tablet:grid-cols-[minmax(0,1fr)_260px]",
  teste: "tablet:grid-cols-[minmax(0,1fr)_300px]",
};

export type TecladoRegistroProps = {
  colunas: ColunasDoTeclado;
  principal: ReactNode;
  secundarios: ReactNode;
  /** Filhos da área de apoio (no tablet em pé viram uma grade de 2 colunas; quem chama posiciona). */
  apoio: ReactNode;
};

export function TecladoRegistro({ colunas, principal, secundarios, apoio }: TecladoRegistroProps) {
  return (
    <section
      aria-label="Registrar"
      className={clsx(
        "teclado-registro order-first grid flex-none grid-cols-1 gap-3",
        "tablet:grid-rows-[clamp(220px,24dvh,300px)_auto] tablet:gap-4",
        "posto:order-none posto:h-[260px] posto:grid-rows-1",
        GRADE[colunas],
      )}
    >
      {principal}
      {secundarios}
      <div
        className={clsx(
          "flex min-w-0 flex-col gap-3",
          "tablet:col-span-2 tablet:grid tablet:gap-4",
          "posto:col-span-1 posto:flex posto:min-h-0 posto:gap-3",
          APOIO[colunas],
        )}
      >
        {apoio}
      </div>
    </section>
  );
}
