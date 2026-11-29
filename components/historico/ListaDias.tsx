"use client";

import { type ReactNode, useState } from "react";

import { comParametros } from "@/lib/url/parametros";

import { LinhaDia } from "./LinhaDia";

// Lista de dias em sanfona dos históricos (SCRUM-63; reaproveitada no Desempenho do RH, SCRUM-69): um dia aberto por
// vez, gravado na URL (`?dia=AAAA-MM-DD`; `?dia=nenhum` = todos fechados). Sem `?dia=`, abre o mais recente.
// A troca vai para a URL com `history.replaceState` (sem ida ao servidor; o `useSearchParams` do Next acompanha).

/** Valor de `?dia=` quando o operador fechou todos. */
export const NENHUM_DIA = "nenhum";

export type DiaDaLista = {
  /** `AAAA-MM-DD` (vai para a URL). */
  id: string;
  data: string;
  semana: string;
  meio: ReactNode;
  metricas: ReactNode;
  detalhe: ReactNode;
  alerta?: boolean;
};

export type ListaDiasProps = {
  dias: readonly DiaDaLista[];
  /** `?dia=` da página: um id, `nenhum`, ou nulo (= o mais recente). */
  diaInicial: string | null;
  /** Nome do parâmetro (padrão `dia`). */
  parametro?: string;
};

/** Dia aberto ao entrar: o pedido na URL, nenhum, ou o primeiro (mais recente). */
export function diaAbertoInicial(dias: readonly { id: string }[], pedido: string | null): string | null {
  if (pedido === NENHUM_DIA) return null;
  if (pedido) return pedido;
  return dias[0]?.id ?? null;
}

/** Troca um parâmetro da URL atual sem navegar (`null` tira). */
export function trocarNaUrl(mudancas: Record<string, string | null>) {
  if (typeof window === "undefined") return;
  const busca = comParametros(window.location.search, mudancas);
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${busca}${window.location.hash}`);
}

export function ListaDias({ dias, diaInicial, parametro = "dia" }: ListaDiasProps) {
  const [aberto, setAberto] = useState<string | null>(() => diaAbertoInicial(dias, diaInicial));

  const alternar = (id: string) => {
    const proximo = aberto === id ? null : id;
    setAberto(proximo);
    trocarNaUrl({ [parametro]: proximo ?? NENHUM_DIA });
  };

  return (
    <>
      {dias.map((d) => (
        <LinhaDia key={d.id} {...d} aberto={aberto === d.id} aoAlternar={() => alternar(d.id)} />
      ))}
    </>
  );
}
