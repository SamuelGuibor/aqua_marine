import type { ReactNode } from "react";

// Miolo das telas de setor (SCRUM-45): ocupa a altura que sobra abaixo da barra e não rola no tablet
// deitado (casca "tela que cabe": a página só rola se o conteúdo passar, como abaixo de 720 px de altura).
// Em só leitura, o <fieldset disabled> desabilita todo botão e campo do miolo de uma vez.
// Vai dentro de `<div className="casca-cabe casca-operador">`, logo depois da barra.

export function MioloOperador({ somenteLeitura, children }: { somenteLeitura: boolean; children?: ReactNode }) {
  return (
    <main className="casca-cabe-miolo flex min-w-0 flex-col px-3 py-3 tablet:px-6 tablet:py-4">
      <fieldset disabled={somenteLeitura} className="contents">
        {children ?? <EmConstrucao />}
      </fieldset>
    </main>
  );
}

/** Miolo vazio até o card de cada setor (SCRUM-49, SCRUM-54, SCRUM-56). */
export function EmConstrucao() {
  return (
    <div className="flex min-h-[160px] flex-1 items-center justify-center rounded-16 border border-dashed border-borda-forte text-18 font-semibold text-texto-apoio">
      Em construção
    </div>
  );
}
