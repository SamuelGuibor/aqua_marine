"use client";

import { useCallback, useSyncExternalStore } from "react";

// "PLACAS POR PACOTE" do Teste & Embalagem (SCRUM-57): preferência do aparelho, sem evento no servidor.
// Vale para os próximos pacotes; não volta ao padrão ao fechar o pacote nem ao trocar de tamanho, e continua
// depois de recarregar (localStorage; se o navegador recusar, vale até recarregar). Dois tablets do mesmo
// setor podem ter valores diferentes. Fora de [mín., máx.] do `setor_config` volta ao padrão.

/** Chave no localStorage: o número de placas, em texto. */
export const CHAVE_PLACAS_POR_PACOTE = "aquapulse.placasPorPacote";

const EVENTO = "aquapulse:placas-por-pacote";

let naMemoria: number | null = null;

export function lerPlacasPorPacote(): number | null {
  try {
    const valor = window.localStorage.getItem(CHAVE_PLACAS_POR_PACOTE);
    if (valor !== null) {
      const n = Number(valor);
      return Number.isInteger(n) ? n : null;
    }
  } catch {
    // segue para a memória
  }
  return naMemoria;
}

function gravar(n: number): void {
  naMemoria = n;
  try {
    window.localStorage.setItem(CHAVE_PLACAS_POR_PACOTE, String(n));
  } catch {
    // fica só na memória
  }
  window.dispatchEvent(new Event(EVENTO));
}

function assinar(aviso: () => void): () => void {
  window.addEventListener("storage", aviso);
  window.addEventListener(EVENTO, aviso);
  return () => {
    window.removeEventListener("storage", aviso);
    window.removeEventListener(EVENTO, aviso);
  };
}

const semValor = () => null;

/** Valor dentro dos limites: o guardado, ou o padrão. */
export function placasValidas(guardado: number | null, padrao: number, min: number, max: number): number {
  return guardado !== null && guardado >= min && guardado <= max ? guardado : padrao;
}

/** [valor, definir]; no servidor e na hidratação vale o padrão. */
export function usePlacasPorPacote(padrao: number, min: number, max: number): [number, (n: number) => void] {
  const guardado = useSyncExternalStore(assinar, lerPlacasPorPacote, semValor);
  const valor = placasValidas(guardado, padrao, min, max);
  const definir = useCallback((n: number) => gravar(Math.min(max, Math.max(min, Math.round(n)))), [min, max]);
  return [valor, definir];
}
