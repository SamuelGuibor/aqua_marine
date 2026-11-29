"use client";

import clsx from "clsx";
import { type KeyboardEvent, type MouseEvent, type ReactNode, useEffect, useId, useRef } from "react";

import { Icone, type NomeIcone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";

// Sobreposição (SCRUM-27; síntese de front §2.5): todo detalhe que abre por cima da tela. Um componente só,
// em cima do <dialog> nativo com showModal(): foco preso, Esc e a página de trás inerte de graça.
// A forma por largura é só CSS, numa marcação só: no celular, tela cheia (ou folha de baixo); do tablet
// para cima, painel lateral à direita ou caixa central. Cabeçalho e rodapé ficam parados; só o corpo rola.
//
// Controlada: `aberta` + `aoFechar`. Para abrir pela URL (?painel=metas) use `useSobreposicaoNaUrl`
// (hooks/useParametroUrl.ts): o "voltar" do navegador fecha e o link pode ser copiado.

export type FormaCelular = "telaCheia" | "folha";
export type FormaLarga = "painel" | "caixa";
export type FormaSobreposicao = "painel" | "caixa" | "folha" | { celular: FormaCelular; tablet: FormaLarga };

/**
 * Largura do tablet para cima. Por faixa (card SCRUM-27): 480 painel; 400 gaveta (440 no tablet em pé);
 * 1180 painel largo (780 no tablet em pé); 1040 caixa (760 no tablet em pé). 440 e 780 valem nas duas.
 */
export type LarguraSobreposicao = 400 | 440 | 480 | 780 | 1040 | 1180;

export type VeuSobreposicao = "painel" | "gaveta" | "folha" | "menu" | "pausa";

/** `atencao`: a caixa âmbar do aviso de parada (SCRUM-60), com borda de 2 px e o véu de .74. */
export type TomSobreposicao = "padrao" | "atencao";

export type SobreposicaoProps = {
  aberta: boolean;
  aoFechar: () => void;
  titulo: ReactNode;
  icone?: NomeIcone;
  forma?: FormaSobreposicao;
  largura?: LarguraSobreposicao;
  /** Rodapé fixo (botões). Dois botões ficam lado a lado à direita; no celular dividem a largura. */
  rodape?: ReactNode;
  /** Tocar no véu fecha. Padrão true; painel com formulário passa false (fecha só no X, Cancelar ou Esc). */
  fechaFora?: boolean;
  /** Sem X, sem Esc e sem véu (aviso de parada, SCRUM-60). */
  travada?: boolean;
  /** Nome da tela de trás, para o "‹ nome" do celular (ex.: "Mesas"). */
  rotuloVoltar?: string;
  /** Cor do véu; padrão pela forma (painel .66, folha .72). Gaveta das Operadoras: "gaveta" (.60). */
  veu?: VeuSobreposicao;
  children?: ReactNode;
  className?: string;
  /** Classe do corpo (padding, gap). */
  classeCorpo?: string;
  tom?: TomSobreposicao;
  /** Substitui o cabeçalho padrão (título + X). Recebe o id que o título deve ter (`aria-labelledby`). */
  cabecalho?: (idTitulo: string) => ReactNode;
};

function formas(forma: FormaSobreposicao): { celular: FormaCelular; tablet: FormaLarga } {
  if (typeof forma === "object") return forma;
  if (forma === "folha") return { celular: "folha", tablet: "caixa" };
  return { celular: "telaCheia", tablet: forma };
}

// Classes por extenso para o Tailwind encontrar.
const CELULAR: Record<FormaCelular, string> = {
  telaCheia: "inset-0 h-dvh w-full rounded-none",
  folha: "inset-x-0 bottom-0 top-auto mb-0 mt-auto h-auto max-h-[88dvh] w-full rounded-t-18 border-t border-borda-controle",
};

const TABLET: Record<FormaLarga, string> = {
  painel:
    "tablet:inset-y-0 tablet:left-auto tablet:right-0 tablet:my-0 tablet:mr-0 tablet:ml-auto tablet:h-dvh tablet:max-h-none " +
    "tablet:max-w-full tablet:rounded-none tablet:rounded-l-14 tablet:border-0 tablet:border-l tablet:border-borda-controle " +
    "tablet:shadow-[-24px_0_48px_rgba(0,0,0,.45)]",
  caixa:
    "tablet:inset-0 tablet:m-auto tablet:h-fit tablet:max-h-[calc(100dvh-48px)] tablet:max-w-[calc(100vw-48px)] " +
    "tablet:rounded-22",
};

/** Fundo, borda da caixa e divisórias por tom (classes por extenso para o Tailwind). */
const TOM: Record<TomSobreposicao, { fundo: string; borda: string; divisor: string }> = {
  padrao: {
    fundo: "bg-nav",
    borda: "tablet:border tablet:border-borda-controle tablet:shadow-[0_24px_64px_rgba(0,0,0,.5)]",
    divisor: "border-borda-nav bg-nav",
  },
  atencao: {
    fundo: "bg-atencao-folha",
    borda: "tablet:border-2 tablet:border-atencao-borda-forte tablet:shadow-[0_24px_64px_theme(colors.veu.sombra-pausa)]",
    divisor: "border-atencao-divisor bg-atencao-folha",
  },
};

const LARGURA: Record<LarguraSobreposicao, string> = {
  400: "tablet:w-[440px] posto:w-[400px]",
  440: "tablet:w-[440px]",
  480: "tablet:w-[480px]",
  780: "tablet:w-[780px]",
  1040: "tablet:w-[760px] posto:w-[1040px]",
  1180: "tablet:w-[780px] posto:w-[1180px]",
};

const VEU: Record<VeuSobreposicao, string> = {
  pausa: "backdrop:bg-veu-pausa",
  painel: "backdrop:bg-veu-painel",
  gaveta: "backdrop:bg-veu-gaveta",
  folha: "backdrop:bg-veu-folha",
  menu: "backdrop:bg-veu-menu",
};

/** Elementos que recebem foco pelo Tab dentro da sobreposição. */
const FOCAVEIS =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function Sobreposicao({
  aberta,
  aoFechar,
  titulo,
  icone,
  forma = "painel",
  largura = 480,
  rodape,
  fechaFora = true,
  travada = false,
  rotuloVoltar = "Voltar",
  veu,
  children,
  className,
  classeCorpo,
  tom = "padrao",
  cabecalho,
}: SobreposicaoProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const quemAbriu = useRef<HTMLElement | null>(null);
  const idTitulo = useId();
  const f = formas(forma);
  const corDoVeu = veu ?? (tom === "atencao" ? "pausa" : f.celular === "folha" ? "folha" : "painel");
  const cores = TOM[tom];

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberta && !dialogo.open) {
      const ativo = document.activeElement;
      quemAbriu.current = ativo instanceof HTMLElement && ativo !== document.body ? ativo : null;
      dialogo.showModal();
    } else if (!aberta && dialogo.open) {
      dialogo.close();
      // Devolve o foco para quem abriu (o navegador nem sempre faz isso quando a URL mudou).
      quemAbriu.current?.focus({ preventScroll: true });
      quemAbriu.current = null;
    }
  }, [aberta]);

  // Fechou sem passar pelo estado (desmontou aberta): tira o modal.
  useEffect(() => {
    const dialogo = ref.current;
    return () => {
      if (dialogo?.open) dialogo.close();
    };
  }, []);

  function tocarNoVeu(e: MouseEvent<HTMLDialogElement>) {
    // O alvo é o próprio <dialog> só no véu (o miolo cobre a caixa inteira).
    if (e.target === e.currentTarget && fechaFora && !travada) aoFechar();
  }

  function prenderFoco(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.key !== "Tab" || !ref.current) return;
    const lista = [...ref.current.querySelectorAll<HTMLElement>(FOCAVEIS)].filter((el) => el.offsetParent !== null);
    if (lista.length === 0) return;
    const primeiro = lista[0];
    const ultimo = lista[lista.length - 1];
    if (e.shiftKey && document.activeElement === primeiro) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primeiro.focus();
    }
  }

  const voltarNoCelular = f.celular === "telaCheia" && !travada;

  return (
    <dialog
      ref={ref}
      data-sobreposicao=""
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        // Esc: quem fecha é o estado (a URL), não o navegador.
        e.preventDefault();
        if (!travada) aoFechar();
      }}
      onClick={tocarNoVeu}
      onKeyDown={prenderFoco}
      className={clsx(
        "fixed m-0 max-h-none max-w-none overflow-hidden border-0 p-0 text-texto",
        cores.fundo,
        CELULAR[f.celular],
        TABLET[f.tablet],
        f.tablet === "caixa" && cores.borda,
        LARGURA[largura],
        VEU[corDoVeu],
        className,
      )}
    >
      {aberta && (
        <div className={clsx("flex flex-col", f.celular === "folha" ? "max-h-[88dvh]" : "h-dvh", f.tablet === "caixa" ? "tablet:h-auto tablet:max-h-[calc(100dvh-48px)]" : "tablet:h-dvh")}>
          {cabecalho ? (
            cabecalho(idTitulo)
          ) : (
          <header
            className={clsx(
              "flex flex-none items-center gap-2.5 border-b border-borda-nav",
              voltarNoCelular ? "min-h-[60px] py-1.5 pl-1.5 pr-3" : "min-h-[60px] px-4 py-1.5",
              "tablet:min-h-[68px] tablet:py-2.5 tablet:pl-5 tablet:pr-3.5",
            )}
          >
            {voltarNoCelular && (
              <button
                type="button"
                onClick={aoFechar}
                className={clsx(
                  "inline-flex h-[48px] flex-none items-center gap-1 rounded-12 pl-1.5 pr-3 text-16 font-semibold text-acao-claro tablet:hidden",
                  EFEITO_TOQUE,
                )}
              >
                <Icone nome="voltar" tamanho={22} traco={2.5} />
                {rotuloVoltar}
              </button>
            )}
            <h2
              id={idTitulo}
              className="flex min-w-0 flex-1 items-center gap-2.5 font-cond text-24 font-extrabold leading-none tablet:text-30"
            >
              {icone && <Icone nome={icone} tamanho={24} className="text-texto-apoio" />}
              <span className="truncate">{titulo}</span>
            </h2>
            {!travada && (
              <button
                type="button"
                onClick={aoFechar}
                aria-label="Fechar"
                className={clsx(
                  "h-toque min-w-[48px] flex-none items-center justify-center rounded-12 text-texto tablet:min-w-[44px] pc:min-w-[40px] tablet:toque:min-w-[44px]",
                  voltarNoCelular ? "hidden tablet:inline-flex" : "inline-flex",
                  EFEITO_TOQUE,
                )}
              >
                <Icone nome="x" tamanho={24} traco={2.2} />
              </button>
            )}
          </header>
          )}
          <div className={clsx("min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 tablet:px-5 tablet:pb-6 tablet:pt-[18px]", classeCorpo)}>
            {children}
          </div>
          {rodape && (
            <footer
              className={clsx(
                "flex flex-none items-center justify-end gap-2.5 border-t px-4 pb-4 pt-3 tablet:px-5 tablet:py-3.5",
                cores.divisor,
                "[&>*]:min-w-0 [&>*]:flex-1 tablet:[&>*]:flex-none",
              )}
            >
              {rodape}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}
