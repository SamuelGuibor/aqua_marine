"use client";

import { useEffect, useSyncExternalStore } from "react";

import { lerPreferencia, usePreferencia } from "./useManterAcordado";

// "Tela cheia" (SCRUM-42): Fullscreen API. O navegador só aceita `requestFullscreen()` durante um
// gesto (toque, clique, tecla), então a tela cheia é pedida no toque seguinte, nunca ao abrir.
// A escolha fica no aparelho (localStorage) e vale para as telas do setor: elas chamam
// `useTelaCheia(lerTelaCheia())` ou `usePreferenciaTelaCheia()`. No iPhone e em navegadores sem a
// API a caixa aparece desabilitada; no app instalado a tela cheia vem do SCRUM-85.

/** Chave no localStorage. "1" ligada, "0" desligada; sem valor = ligada (padrão). */
export const CHAVE_TELA_CHEIA = "aquapulse.telaCheia";

/** Elementos (e o que está dentro deles) cujo toque não pede tela cheia, ex.: a própria caixa "Tela cheia". */
export const ATRIBUTO_SEM_TELA_CHEIA = "data-sem-tela-cheia";

export function lerTelaCheia(): boolean {
  return lerPreferencia(CHAVE_TELA_CHEIA);
}

export function usePreferenciaTelaCheia(): [boolean, (valor: boolean) => void] {
  return usePreferencia(CHAVE_TELA_CHEIA);
}

export function telaCheiaSuportada(): boolean {
  return (
    typeof document !== "undefined" &&
    document.fullscreenEnabled === true &&
    typeof document.documentElement.requestFullscreen === "function"
  );
}

const nada = () => () => {};

/** Se o navegador permite tela cheia; no servidor e na hidratação, sim (evita piscar a caixa desabilitada). */
export function useTelaCheiaSuportada(): boolean {
  return useSyncExternalStore(nada, telaCheiaSuportada, () => true);
}

/** Pede tela cheia. Chame dentro de um gesto (onClick). Sem suporte, ou já em tela cheia, não faz nada. */
export function entrarEmTelaCheia(): void {
  if (!telaCheiaSuportada() || document.fullscreenElement) return;
  document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {
    // Recusado (sem gesto, política do navegador): segue fora da tela cheia.
  });
}

export function sairDaTelaCheia(): void {
  if (typeof document === "undefined" || !document.fullscreenElement) return;
  document.exitFullscreen().catch(() => {});
}

/**
 * Enquanto `ligada`, todo toque ou tecla fora da tela cheia pede a tela cheia (ela precisa de gesto,
 * e o operador pode ter saído dela). Ao desligar, sai da tela cheia.
 */
export function useTelaCheia(ligada: boolean): void {
  useEffect(() => {
    if (!telaCheiaSuportada()) return;
    if (!ligada) {
      sairDaTelaCheia();
      return;
    }
    const aoGesto = (evento: Event) => {
      if (evento instanceof KeyboardEvent && evento.key === "Escape") return;
      const alvo = evento.target;
      if (alvo instanceof Element && alvo.closest(`[${ATRIBUTO_SEM_TELA_CHEIA}]`)) return;
      entrarEmTelaCheia();
    };
    document.addEventListener("click", aoGesto, true);
    document.addEventListener("keydown", aoGesto, true);
    return () => {
      document.removeEventListener("click", aoGesto, true);
      document.removeEventListener("keydown", aoGesto, true);
    };
  }, [ligada]);
}
