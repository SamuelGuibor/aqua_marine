"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { Icone, type NomeIcone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";

// Menu "⋯" (SCRUM-27): botão 48×48 que abre a lista de ações. Itens de 48 no celular e 44 do tablet
// para cima. Fecha com Esc, tocando fora ou escolhendo um item; o foco volta para o botão.

export type ItemMenu = {
  rotulo: string;
  icone?: NomeIcone;
  /** Navega. */
  href?: string;
  aoTocar?: () => void;
  perigo?: boolean;
  desabilitado?: boolean;
};

export type MenuMaisProps = {
  itens: readonly ItemMenu[];
  /** Nome do botão para o leitor de tela. */
  rotulo?: string;
  /** Nome do menu aberto (padrão: o mesmo do botão), ex.: "Mais opções". */
  rotuloMenu?: string;
  className?: string;
};

export function MenuMais({ itens, rotulo = "Mais ações", rotuloMenu, className }: MenuMaisProps) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const idMenu = useId();

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAberto(false);
        botao.current?.focus();
      }
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    // Primeiro item recebe o foco.
    caixa.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  function escolher(item: ItemMenu) {
    setAberto(false);
    botao.current?.focus();
    item.aoTocar?.();
  }

  const classeItem = (item: ItemMenu) =>
    clsx(
      "flex min-h-[48px] w-full items-center gap-3 rounded-10 px-3 text-left text-16 font-semibold tablet:min-h-[44px]",
      item.perigo ? "text-perda-claro" : "text-texto",
      "hover:bg-cartao-hover focus-visible:bg-cartao-hover",
      EFEITO_TOQUE,
    );

  return (
    <div ref={caixa} className={clsx("relative", className)}>
      <button
        ref={botao}
        type="button"
        aria-label={rotulo}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={aberto ? idMenu : undefined}
        onClick={() => setAberto((a) => !a)}
        className={clsx("inline-flex h-[48px] w-[48px] items-center justify-center rounded-12 text-texto", EFEITO_TOQUE)}
      >
        <Icone nome="mais-opcoes" tamanho={24} />
      </button>
      {aberto && (
        <div
          id={idMenu}
          role="menu"
          aria-label={rotuloMenu ?? rotulo}
          className="absolute right-0 top-[calc(100%+6px)] z-30 flex min-w-[210px] flex-col rounded-14 border border-borda-controle bg-cartao p-1.5 shadow-[0_16px_40px_rgba(0,0,0,.5)]"
        >
          {itens.map((item) =>
            item.href && !item.desabilitado ? (
              <Link key={item.rotulo} role="menuitem" href={item.href} onClick={() => setAberto(false)} className={classeItem(item)}>
                {item.icone && <Icone nome={item.icone} tamanho={20} />}
                {item.rotulo}
              </Link>
            ) : (
              <button
                key={item.rotulo}
                type="button"
                role="menuitem"
                disabled={item.desabilitado}
                onClick={() => escolher(item)}
                className={classeItem(item)}
              >
                {item.icone && <Icone nome={item.icone} tamanho={20} />}
                {item.rotulo}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
