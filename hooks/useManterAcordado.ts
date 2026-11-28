"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

// "Manter a tela sempre ligada" (SCRUM-42): Screen Wake Lock, pedido de novo cada vez que a
// página volta a ficar visível (o navegador solta a trava ao trocar de aba ou apagar a tela).
// A escolha fica no aparelho (localStorage; o SCRUM-86 migra para o Dexie) e vale para as telas
// do setor: elas chamam `useManterAcordado(lerManterAcordado())` ou `usePreferenciaManterAcordado()`.

/** Chave no localStorage. "1" ligado, "0" desligado; sem valor = ligado (padrão). */
export const CHAVE_MANTER_ACORDADO = "aquapulse.manterTelaLigada";

const EVENTO_PREFERENCIA = "aquapulse:preferencia";

// Se o localStorage não existir ou recusar (aba anônima, dados bloqueados), a escolha vale até recarregar.
const naMemoria = new Map<string, boolean>();

/** Preferência liga/desliga guardada no aparelho. Padrão: ligada. */
export function lerPreferencia(chave: string): boolean {
  try {
    const valor = window.localStorage.getItem(chave);
    if (valor !== null) return valor === "1";
  } catch {
    // segue para a memória
  }
  return naMemoria.get(chave) ?? true;
}

export function gravarPreferencia(chave: string, valor: boolean): void {
  naMemoria.set(chave, valor);
  try {
    window.localStorage.setItem(chave, valor ? "1" : "0");
  } catch {
    // fica só na memória
  }
  window.dispatchEvent(new Event(EVENTO_PREFERENCIA));
}

function assinarPreferencias(aviso: () => void): () => void {
  window.addEventListener("storage", aviso);
  window.addEventListener(EVENTO_PREFERENCIA, aviso);
  return () => {
    window.removeEventListener("storage", aviso);
    window.removeEventListener(EVENTO_PREFERENCIA, aviso);
  };
}

/** [valor, definir] de uma preferência do aparelho; no servidor e na hidratação vale o padrão (ligada). */
export function usePreferencia(chave: string): [boolean, (valor: boolean) => void] {
  const valor = useSyncExternalStore(
    assinarPreferencias,
    () => lerPreferencia(chave),
    () => true,
  );
  const definir = useCallback((novo: boolean) => gravarPreferencia(chave, novo), [chave]);
  return [valor, definir];
}

export function lerManterAcordado(): boolean {
  return lerPreferencia(CHAVE_MANTER_ACORDADO);
}

export function usePreferenciaManterAcordado(): [boolean, (valor: boolean) => void] {
  return usePreferencia(CHAVE_MANTER_ACORDADO);
}

export function manterAcordadoSuportado(): boolean {
  return typeof navigator !== "undefined" && "wakeLock" in navigator;
}

const nada = () => () => {};

/** Se o navegador tem Screen Wake Lock; no servidor e na hidratação, sim (evita piscar a caixa desabilitada). */
export function useManterAcordadoSuportado(): boolean {
  return useSyncExternalStore(nada, manterAcordadoSuportado, () => true);
}

/** Mantém a tela acesa enquanto `ligado`; solta a trava ao desligar ou desmontar. */
export function useManterAcordado(ligado: boolean): void {
  useEffect(() => {
    if (!ligado || !manterAcordadoSuportado()) return;
    let ativo = true;
    let trava: WakeLockSentinel | null = null;

    const pedir = async () => {
      if (document.visibilityState !== "visible" || (trava && !trava.released)) return;
      try {
        const nova = await navigator.wakeLock.request("screen");
        if (ativo) trava = nova;
        else void nova.release().catch(() => {});
      } catch {
        // Recusado (economia de bateria, política do navegador): a tela apaga como de costume.
      }
    };
    const aoMudarVisibilidade = () => {
      if (document.visibilityState === "visible") void pedir();
    };

    void pedir();
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    return () => {
      ativo = false;
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
      void trava?.release().catch(() => {});
      trava = null;
    };
  }, [ligado]);
}
