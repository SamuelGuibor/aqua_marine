import type { ReactNode } from "react";

import { BotaoVoltar, Esqueleto } from "@/components/base";
import { ConfigurarTablet, type ConfigurarTabletProps } from "@/components/configurar/ConfigurarTablet";
import { Logo } from "@/components/Logo";

// Configurar tablet (SCRUM-42), quadros Tela-ConfigTablet-*. Só props: a página real lê a sessão e o
// vínculo atrás de <Suspense> e entrega o miolo à casca; a galeria entrega os exemplos.
// PC e tablet deitado (largo:): passos à esquerda e formulário de 560 px à direita.
// Tablet em pé e celular: formulário em cima (longe do teclado) e passos embaixo.
// Vinculado: o cartão (data-vinculado) substitui passos e formulário.

const PASSOS = [
  {
    titulo: "O administrador cria o tablet",
    texto: "No computador, em Admin › Tablets, ele dá um nome ao tablet e escolhe o setor.",
  },
  { titulo: "O sistema gera um ID", texto: "Aparece na tela do admin, junto com um QR code." },
  {
    titulo: "Você vincula aqui",
    texto: "Cole o ID, digite ou escaneie o QR code. O tablet passa a abrir direto no setor.",
  },
] as const;

function PassosComoFunciona() {
  return (
    <section
      aria-labelledby="como-funciona"
      // Some quando o miolo mostra o cartão vinculado.
      className="flex min-w-0 flex-col gap-4 group-has-[[data-vinculado]]/miolo:hidden largo:flex-1"
    >
      <h2 id="como-funciona" className="text-15 font-bold uppercase tracking-[.1em] text-texto-apoio">
        Como funciona
      </h2>
      <ol className="flex flex-col gap-4">
        {PASSOS.map((passo, indice) => (
          <li
            key={passo.titulo}
            className="flex items-start gap-[14px] rounded-16 border border-borda bg-cartao p-4 tablet:gap-[18px] tablet:p-5"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-borda-controle bg-azulejo-botao font-cond text-22 font-extrabold text-acao-claro"
            >
              {indice + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className="text-18 font-bold tablet:text-19">{passo.titulo}</h3>
              <p className="text-15 leading-[1.45] text-texto-3 tablet:text-16">{passo.texto}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Cabeçalho e passos (casca estática); `children` é o formulário ou o cartão vinculado. */
export function CascaConfigTablet({ children }: { children: ReactNode }) {
  return (
    <div className="casca-cabe gap-5 p-4 tablet:gap-7 tablet:px-8 tablet:py-7 largo:gap-8 largo:px-14 largo:py-9">
      <header className="flex items-start gap-[14px] tablet:items-center tablet:gap-5">
        <BotaoVoltar href="/area" rotulo="Voltar para a Área" />
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-cond text-30 font-extrabold leading-none tablet:text-40">Configurar tablet</h1>
          <p className="text-15 leading-[1.35] text-texto-3 tablet:text-17 tablet:leading-snug">
            Feito uma vez por aparelho. Depois ele abre direto no setor certo.
          </p>
        </div>
        <Logo forma="simbolo" tamanho={56} className="ml-auto hidden tablet:block" />
      </header>

      <main className="casca-cabe-miolo group/miolo flex flex-col gap-5 tablet:gap-7 largo:flex-row largo:items-start largo:gap-8">
        <PassosComoFunciona />
        {children}
      </main>
    </div>
  );
}

/** Lugar do formulário enquanto a sessão e o vínculo são lidos. */
export function EsperaDoVinculo() {
  return (
    <section
      aria-label="Vincular este tablet"
      aria-busy="true"
      className="order-first flex flex-col gap-5 rounded-20 border border-borda bg-cartao p-5 tablet:p-8 largo:order-none largo:w-[560px] largo:shrink-0 largo:self-start"
    >
      <Esqueleto
        forma="bloco"
        quantas={4}
        className="!h-[60px] tablet:!h-[72px] largo:!h-[64px]"
        rotulo="Carregando o vínculo deste aparelho"
      />
    </section>
  );
}

export type VistaConfigTabletProps = ConfigurarTabletProps;

export function VistaConfigTablet(props: VistaConfigTabletProps) {
  return (
    <CascaConfigTablet>
      <ConfigurarTablet {...props} />
    </CascaConfigTablet>
  );
}
