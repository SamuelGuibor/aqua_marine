import { FormularioEntrar, type AcaoEntrar, type ExemploEntrar } from "@/components/entrada/FormularioEntrar";
import { Logo } from "@/components/Logo";

// Tela Entrar (SCRUM-35), quadros Tela-Entrar-*. Shell estático: a faixa da marca e o cartão;
// só o formulário é Client Component. As cores `marca.*` só existem nesta tela.
//
// Arranjo (docs/mapa/entrar.md §8): celular faixa curta em linha; de 768 a 1023 faixa no topo
// (340 px) e formulário logo abaixo, alto, longe do teclado; de 1024 em diante duas colunas.

export type VistaEntrarProps = {
  /** A Server Action `entrar`. Sem ela (galeria), o envio é de mentira. */
  acao?: AcaoEntrar;
  /** Galeria: estado parado (erro, enviando…). */
  exemplo?: ExemploEntrar;
};

export function VistaEntrar({ acao, exemplo }: VistaEntrarProps) {
  return (
    <div className="casca-cabe bg-fundo text-texto largo:flex-row">
      <aside
        className={
          "relative flex shrink-0 items-center gap-4 overflow-hidden bg-marca-azul px-5 py-6 text-texto-branco " +
          "tablet:min-h-[340px] tablet:flex-col tablet:items-stretch tablet:justify-end tablet:gap-7 tablet:p-12 " +
          "largo:w-[520px] largo:justify-between largo:gap-8 largo:p-14"
        }
      >
        <Onda />
        <div
          aria-hidden="true"
          className="relative flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-16 bg-texto-branco tablet:h-[92px] tablet:w-[92px] tablet:rounded-24"
        >
          <Logo forma="simbolo" tamanho={44} className="tablet:h-[68px] tablet:w-[68px]" />
        </div>
        <div className="relative flex min-w-0 flex-col gap-1 tablet:gap-3.5">
          <span className="text-14 font-bold leading-tight tracking-[.12em] text-marca-ciano">AQUAPULSE</span>
          <h1 className="font-cond text-30 font-extrabold leading-none tablet:text-56">Sistema de produção</h1>
          <p className="hidden max-w-[380px] text-19 leading-[1.45] text-marca-texto tablet:block">
            Registro da fábrica no tablet e acompanhamento do RH no computador, com o mesmo número nos dois.
          </p>
        </div>
      </aside>

      <main className="casca-cabe-miolo flex min-w-0 justify-center px-4 pb-8 pt-6 tablet:px-12 tablet:py-14 largo:items-center largo:px-8 largo:py-10">
        <div className="flex w-full flex-col gap-9 tablet:max-w-[560px] largo:max-w-[440px]">
          <Logo tamanho={46} className="hidden largo:block" />
          <FormularioEntrar acao={acao} exemplo={exemplo} />
        </div>
      </main>
    </div>
  );
}

/** Onda decorativa do protótipo (620×230). Some no celular. */
function Onda() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="620"
      height="230"
      viewBox="0 0 620 230"
      className="pointer-events-none absolute hidden tablet:-right-[140px] tablet:top-7 tablet:block largo:-left-10 largo:right-auto largo:top-[262px]"
    >
      <path
        d="M0 78 C 70 132, 170 150, 290 96 S 520 22, 620 104 C 540 74, 430 86, 310 140 S 80 196, 0 78 Z"
        className="fill-marca-ciano"
        fillOpacity={0.22}
      />
      <path
        d="M150 178 C 250 164, 330 112, 440 110 S 590 140, 620 176 C 560 158, 470 150, 380 176 S 220 212, 150 178 Z"
        className="fill-marca-onda"
        fillOpacity={0.75}
      />
    </svg>
  );
}
