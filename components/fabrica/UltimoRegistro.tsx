"use client";

import clsx from "clsx";

import { EFEITO_TOQUE } from "@/components/base/estilos";
import { formatarHora } from "@/lib/formatar";

import type { CorDoEvento, EventoUltimo, SetorDaTela } from "./contas";

// Caixa "Último registro · hh:mm:ss" (SCRUM-49, 52, 56): bolinha na cor do tipo, o texto do último evento e,
// quando o último é um "+" do lote aberto, o `Desfazer` (em cadeia: a tela recalcula o alvo depois de cada um).
// Arranjo: linha no celular (mín. 72 px) e no posto (ocupa a sobra da coluna); coluna no tablet em pé
// (texto em cima, `Desfazer` embaixo, esticado). Recusa do servidor aparece no lugar do texto, em âmbar.

const COR: Record<Exclude<CorDoEvento, "info">, string> = {
  boa: "bg-boa",
  vazio: "bg-atencao",
  perda: "bg-perda",
  ajuste: "bg-texto-apoio",
};

const COR_INFO: Record<SetorDaTela, string> = { inj: "bg-setor-inj", tes: "bg-setor-tes" };

export type UltimoRegistroProps = {
  setor: SetorDaTela;
  evento: EventoUltimo | null;
  aoDesfazer: (alvoId: string) => void;
  /** "Reabrir" do lote/pacote fechado por engano (só com o novo ainda vazio). */
  aoReabrir?: (r: { loteId: string; loteAtualId: string }) => void;
  /** Texto da recusa do servidor (some sozinho). */
  aviso?: string | null;
  className?: string;
};

export function UltimoRegistro({ setor, evento, aoDesfazer, aoReabrir, aviso, className }: UltimoRegistroProps) {
  const alvo = evento?.alvoDesfazer ?? null;
  const reabrir = aoReabrir ? (evento?.reabrir ?? null) : null;
  return (
    <div
      className={clsx(
        "flex min-h-[72px] min-w-0 items-center justify-between gap-2.5 rounded-14 border border-borda bg-cartao py-2 pl-3.5 pr-2",
        "tablet:flex-col tablet:items-stretch tablet:justify-center tablet:px-3.5 tablet:py-3",
        "posto:min-h-0 posto:flex-row posto:items-center posto:justify-between posto:py-0 posto:pl-4 posto:pr-3",
        className,
      )}
    >
      <div aria-live="polite" className="flex min-w-0 flex-1 flex-col gap-1 tablet:flex-none posto:flex-1">
        <span className="text-14 text-texto-apoio">
          {evento ? `Último registro · ${formatarHora(evento.em, true)}` : "Último registro"}
        </span>
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={clsx(
              "h-2.5 w-2.5 flex-none rounded-full",
              aviso ? "bg-atencao" : !evento ? "bg-texto-apoio" : evento.cor === "info" ? COR_INFO[setor] : COR[evento.cor],
            )}
          />
          <span
            className={clsx(
              "truncate text-18 font-bold",
              aviso ? "text-atencao-claro" : !evento ? "text-texto-apoio" : "text-texto",
            )}
          >
            {aviso ?? evento?.texto ?? "Nenhum registro ainda"}
          </span>
        </span>
      </div>
      {reabrir && (
        <button
          type="button"
          onClick={() => aoReabrir?.(reabrir)}
          className={clsx(
            "inline-flex min-h-[52px] flex-none items-center justify-center gap-1.5 rounded-12 border border-borda-forte bg-fundo-trilho px-4 text-17 font-bold text-texto",
            EFEITO_TOQUE,
          )}
        >
          Reabrir
        </button>
      )}
      {alvo && (
        <button
          type="button"
          onClick={() => aoDesfazer(alvo)}
          className={clsx(
            "inline-flex min-h-[52px] flex-none items-center justify-center gap-1.5 rounded-12 border border-borda-forte bg-fundo-trilho px-4 text-17 font-bold text-texto",
            EFEITO_TOQUE,
          )}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
          </svg>
          Desfazer
        </button>
      )}
    </div>
  );
}
