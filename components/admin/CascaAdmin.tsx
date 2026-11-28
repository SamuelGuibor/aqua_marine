import type { ReactNode } from "react";

import { type AbaAdmin, NavegacaoAdmin } from "./NavegacaoAdmin";
import { ID_DO_PAINEL } from "./navegacao-url";

// Casca das telas do Admin (SCRUM-41/43): "tela que cabe" (docs/larguras.md), a barra do Admin e o
// miolo limitado a 1360 px. Nada fica fixo: a página inteira rola. Usada pelo layout de app/(admin)
// e pela galeria (que passa a aba ativa).

export function CascaAdmin({ abaAtiva, children }: { abaAtiva?: AbaAdmin; children: ReactNode }) {
  return (
    <div className="casca-cabe bg-fundo text-texto">
      <NavegacaoAdmin abaAtiva={abaAtiva} />
      <main className="casca-cabe-miolo px-4 pb-12 pt-5 tablet:px-5 tablet:pb-[72px] tablet:pt-8">
        <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-5">{children}</div>
      </main>
    </div>
  );
}

/** Título, texto de apoio e a ação principal ("+ Novo tablet"). 40/17 px; 32/16 no celular. */
export function TopoAdmin({ titulo, texto, acao }: { titulo: string; texto: ReactNode; acao?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-cond text-32 font-extrabold leading-[1.1] tablet:text-40">{titulo}</h1>
        <p className="text-16 leading-[1.45] text-texto-3 tablet:text-17">{texto}</p>
      </div>
      {acao}
    </div>
  );
}

/** Lista à esquerda e painel à direita a partir de 1024; abaixo, um embaixo do outro. */
export function SecaoAdmin({ lista, painel }: { lista: ReactNode; painel?: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 largo:flex-row largo:items-start">
      <div className="flex min-w-0 flex-col gap-3 largo:[flex:3_1_560px]">{lista}</div>
      {painel && <div className="min-w-0 largo:[flex:2_1_400px]">{painel}</div>}
    </section>
  );
}

/** O cartão do painel de detalhe (id usado para rolar até ele no tablet em pé e no celular). */
export function CaixaPainel({ children, rotulo }: { children: ReactNode; rotulo: string }) {
  return (
    <aside
      id={ID_DO_PAINEL}
      aria-label={rotulo}
      className="flex scroll-mt-4 flex-col gap-[18px] rounded-16 border border-borda bg-cartao p-[18px] tablet:p-6"
    >
      {children}
    </aside>
  );
}

/** Título de bloco de risco ("SE O TABLET FOR TROCADO OU PERDIDO"). */
export function ZonaDeRisco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-t border-fundo-trilho pt-3.5">
      <span className="text-15 font-bold uppercase text-texto-apoio">{titulo}</span>
      {children}
    </div>
  );
}
