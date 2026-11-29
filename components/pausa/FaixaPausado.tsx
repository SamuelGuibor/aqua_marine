"use client";

import clsx from "clsx";

import { Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { formatarDuracao } from "@/lib/dominio/tempo";
import { formatarHora } from "@/lib/formatar";
import { minutosDesde } from "@/lib/tablet/pausa";

import { usePausa } from "./ProvedorPausa";

// Faixa amarela de pausado (SCRUM-61, `.pz-banda` dos quadros Tela-*-Pausa), logo abaixo da barra do setor:
// `Pausado · {motivo}` e `desde {hora} · há {tempo} · o RH vê este motivo em Pausas`, com o `Retomar` à direita
// (no celular, embaixo em largura total). O tempo anda com o relógio do provedor. Sem o botão em só leitura.
// `data-faixa-pausa` deixa a casca apertar os azulejos em 1280×800 (`.casca-operador:has(...)`).

export type FaixaPausadoProps = {
  motivo: string;
  /** Início da pausa (ISO). */
  desde: string;
  agoraMs: number;
  /** Sem ela, a faixa aparece sem o botão (só leitura). */
  aoRetomar?: () => void;
};

export function FaixaPausado({ motivo, desde, agoraMs, aoRetomar }: FaixaPausadoProps) {
  return (
    <div
      role="status"
      data-faixa-pausa=""
      className="flex flex-none flex-wrap items-center gap-3.5 border-b-2 border-atencao-borda-forte bg-atencao-fundo px-3 py-2.5 text-atencao-claro-2 tablet:flex-nowrap tablet:px-6"
    >
      <span
        aria-hidden="true"
        className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-10 bg-atencao text-atencao-sobre"
      >
        <Icone nome="pausa" tamanho={22} traco={3} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-18 font-bold leading-tight text-texto">Pausado · {motivo}</span>
        <span className="text-15 leading-snug">
          desde {formatarHora(desde)} · há {formatarDuracao(minutosDesde(desde, agoraMs))} · o RH vê este motivo em Pausas
        </span>
      </div>
      {aoRetomar && (
        <button
          type="button"
          onClick={aoRetomar}
          className={clsx(
            "h-[52px] flex-none basis-full rounded-12 bg-atencao px-6 font-cond text-22 font-extrabold text-atencao-sobre tablet:basis-auto",
            "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-texto",
            EFEITO_TOQUE,
          )}
        >
          Retomar
        </button>
      )}
    </div>
  );
}

/** A faixa da tela de setor: aparece só com pausa aberta. */
export function FaixaPausadoDoSetor() {
  const p = usePausa();
  if (p.situacao?.tipo !== "pausado") return null;
  return (
    <FaixaPausado
      motivo={p.situacao.texto}
      desde={p.situacao.desde}
      agoraMs={p.agoraMs}
      aoRetomar={p.somenteLeitura ? undefined : p.retomar}
    />
  );
}
