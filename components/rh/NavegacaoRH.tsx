"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { EFEITO_TOQUE } from "@/components/base/estilos";
import { Relogio } from "@/components/casca/Relogio";
import { Logo } from "@/components/Logo";
import { MenuMais } from "@/components/sobreposicao/MenuMais";
import { abrirSobreposicaoNaUrl } from "@/hooks/useParametroUrl";

import { IconeRH, type NomeIconeRH } from "./IconeRH";
import { useItensDoMenuRH } from "./MenuRH";

// Barra das telas do RH (SCRUM-66), uma marcação só para as três formas (troca por CSS):
// - PC (≥ 1200): uma linha de 68 px, logo · abas · Metas e Exportar · relógio, até 1360 px.
// - Tablet (768 a 1199): logo + relógio (60 px) em cima; abas (52 px) + Metas e Exportar (44 px) embaixo.
// - Celular (< 768): topo parado de 60 px (logo, relógio, "⋯"); as abas viram barra fixa embaixo (4 colunas).
// Metas e Exportar só põem `?painel=` na URL (com entrada no histórico: o voltar fecha); os painéis são de
// SCRUM-80 e SCRUM-82. A aba ativa vem do caminho; a galeria passa `abaAtiva`.

export type AbaRH = "agora" | "desempenho" | "pedidos" | "pausas";

type Aba = { chave: AbaRH; href: string; icone: NomeIconeRH; texto: string; curto?: string };

export const ABAS_RH: readonly Aba[] = [
  { chave: "agora", href: "/rh/agora", icone: "agora", texto: "Agora" },
  { chave: "desempenho", href: "/rh/desempenho", icone: "desempenho", texto: "Desempenho" },
  { chave: "pedidos", href: "/rh/pedidos", icone: "pedidos", texto: "Pedidos e estoque", curto: "Pedidos" },
  { chave: "pausas", href: "/rh/pausas", icone: "pausas", texto: "Pausas" },
];

/** Abre um painel do RH (`?painel=metas` ou `?painel=exportar`) sem trocar de tela nem perder os outros parâmetros. */
export function abrirPainelRH(painel: "metas" | "exportar") {
  abrirSobreposicaoNaUrl("painel", painel);
}

export type NavegacaoRHProps = {
  /** Galeria: a aba ativa (fora de /rh o caminho não diz). */
  abaAtiva?: AbaRH;
  /** Galeria: relógio parado ("09:49"). */
  relogioFixo?: string;
};

const ACAO =
  "h-toque inline-flex items-center gap-2 whitespace-nowrap rounded-10 border border-borda-controle bg-transparent px-3.5 text-15 font-semibold text-texto hover:bg-cartao-selecionado";

export function NavegacaoRH({ abaAtiva, relogioFixo }: NavegacaoRHProps) {
  const caminho = usePathname();
  const ativa =
    abaAtiva ?? ABAS_RH.find((aba) => caminho === aba.href || caminho.startsWith(`${aba.href}/`))?.chave;
  const extras = useItensDoMenuRH();

  return (
    <header
      data-barra-rh=""
      className="sticky top-0 z-20 border-b border-borda-nav bg-nav pl-4 pr-2 tablet:static tablet:px-6 pc:px-10"
    >
      <div
        className={clsx(
          "mx-auto grid min-h-[60px] w-full max-w-[1360px] items-center gap-x-1",
          "grid-cols-[minmax(0,1fr)_auto_auto] [grid-template-areas:'logo_hora_mais']",
          "tablet:grid-cols-[minmax(0,1fr)_auto] tablet:gap-x-4 tablet:[grid-template-areas:'logo_hora'_'tabs_acts']",
          "pc:min-h-[68px] pc:grid-cols-[auto_minmax(0,1fr)_auto_auto] pc:gap-x-7 pc:[grid-template-areas:'logo_tabs_acts_hora']",
        )}
      >
        <Link
          href="/area"
          aria-label="AquaPulse RH: escolher área"
          className="inline-flex min-h-[48px] min-w-0 items-center gap-2 justify-self-start rounded-10 text-texto no-underline [grid-area:logo] tablet:min-h-[60px] tablet:gap-3.5 pc:min-h-[48px]"
        >
          <Logo tamanho={30} className="h-6 w-[175px] tablet:h-[30px] tablet:w-[219px]" />
          <span className="whitespace-nowrap rounded-full border border-borda-acao bg-cartao-selecionado px-[9px] py-[3px] text-14 font-bold tracking-[.04em] text-acao-claro-2 tablet:px-3 tablet:py-[5px]">
            RH
          </span>
        </Link>

        <nav
          aria-label="Telas do RH"
          data-abas-rh=""
          className={clsx(
            "fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-borda-nav bg-nav px-1.5 pb-1.5 [grid-area:tabs]",
            "tablet:static tablet:z-auto tablet:flex tablet:gap-1 tablet:self-stretch tablet:border-0 tablet:bg-transparent tablet:p-0",
          )}
        >
          {ABAS_RH.map((aba) => {
            const atual = aba.chave === ativa;
            return (
              <Link
                key={aba.chave}
                href={aba.href}
                aria-current={atual ? "page" : undefined}
                className={clsx(
                  "flex min-h-[62px] min-w-0 flex-col items-center justify-center gap-1 whitespace-nowrap border-t-[3px] px-1 text-14 no-underline",
                  "tablet:min-h-[52px] tablet:flex-row tablet:gap-2 tablet:border-b-[3px] tablet:border-t-0 tablet:px-3 tablet:text-16",
                  "pc:min-h-[68px] pc:px-3.5",
                  atual
                    ? "border-acao-selecao font-bold text-texto-branco"
                    : "border-transparent font-semibold text-texto-3 hover:text-texto",
                )}
              >
                <IconeRH nome={aba.icone} tamanho={22} className="tablet:size-5" />
                {aba.curto ? (
                  <>
                    <span data-rotulo="longo" className="hidden pc:inline">
                      {aba.texto}
                    </span>
                    <span data-rotulo="curto" className="pc:hidden">
                      {aba.curto}
                    </span>
                  </>
                ) : (
                  <span>{aba.texto}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 [grid-area:acts] tablet:flex">
          <button type="button" aria-haspopup="dialog" onClick={() => abrirPainelRH("metas")} className={clsx(ACAO, EFEITO_TOQUE)}>
            <IconeRH nome="metas" />
            Metas
          </button>
          <button type="button" aria-haspopup="dialog" onClick={() => abrirPainelRH("exportar")} className={clsx(ACAO, EFEITO_TOQUE)}>
            <IconeRH nome="exportar" />
            Exportar
          </button>
        </div>

        <Relogio
          formato="hora"
          fixo={relogioFixo}
          className="justify-self-end font-cond text-22 font-bold text-texto-2 [grid-area:hora] tablet:text-24"
        />

        <MenuMais
          rotulo="Metas e Exportar"
          rotuloMenu="Mais opções"
          className="[grid-area:mais] tablet:hidden"
          itens={[
            { rotulo: "Metas", aoTocar: () => abrirPainelRH("metas") },
            { rotulo: "Exportar", aoTocar: () => abrirPainelRH("exportar") },
            ...extras,
          ]}
        />
      </div>
    </header>
  );
}
