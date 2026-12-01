"use client";

import clsx from "clsx";
import { type PointerEvent, useEffect, useRef, useState } from "react";

import { Botao } from "@/components/base";
import { formatarHora } from "@/lib/formatar";

// "Fechar dia… (segurar 2 s)" (SCRUM-52, 54, 56): só age depois de 2 s segurando, com o preenchimento do
// progresso à vista; soltar antes cancela e nada é gravado. Pelo teclado, Enter/Espaço seguro também vale.
// Com total zero pede confirmação antes. Depois de fechado, mostra "Dia fechado às hh:mm" no lugar.
// Quem decide o que gravar é a tela (`aoFechar`, que manda `jornada.fechar` pelo sync).

export const SEGURAR_MS = 2_000;

/** "Cancelar" e "Fechar com zero": 48 px no celular (alvo de toque mínimo), 44 do tablet para cima. */
const ALTURA_CONFIRMAR = "!min-h-[48px] tablet:!min-h-[44px]";

export type FecharDiaProps = {
  /** ISO da hora do fechamento de hoje; com ela, o botão vira o texto "Dia fechado às hh:mm". */
  fechadoEm: string | null;
  /** Total do dia (zero pede confirmação). */
  total: number;
  aoFechar: (confirmouZero: boolean) => void;
  /** "Reabrir" depois de fechado (fechou por engano); sem ele só o texto aparece. */
  aoReabrir?: () => void;
  disabled?: boolean;
  /** Tom do tracejado: neutro (Injetora e Teste) ou o da Montagem. */
  tom?: "neutro" | "mon";
  className?: string;
  /** Galeria: abre já com a confirmação "Fechar o dia com zero?" (só vale com total zero). */
  confirmandoZeroInicial?: boolean;
};

export function FecharDia({
  fechadoEm,
  total,
  aoFechar,
  aoReabrir,
  disabled,
  tom = "neutro",
  className,
  confirmandoZeroInicial = false,
}: FecharDiaProps) {
  const [progresso, setProgresso] = useState(0);
  const [confirmarZero, setConfirmarZero] = useState(confirmandoZeroInicial && total === 0);
  const inicio = useRef<number | null>(null);
  const quadro = useRef<number | undefined>(undefined);

  useEffect(() => () => cancelAnimationFrame(quadro.current ?? 0), []);

  function concluir() {
    parar();
    if (total === 0) setConfirmarZero(true);
    else aoFechar(false);
  }

  function andar() {
    if (inicio.current === null) return;
    const p = Math.min(1, (performance.now() - inicio.current) / SEGURAR_MS);
    setProgresso(p);
    if (p >= 1) concluir();
    else quadro.current = requestAnimationFrame(andar);
  }

  function comecar() {
    if (disabled || inicio.current !== null) return;
    inicio.current = performance.now();
    quadro.current = requestAnimationFrame(andar);
  }

  function parar() {
    inicio.current = null;
    cancelAnimationFrame(quadro.current ?? 0);
    setProgresso(0);
  }

  if (fechadoEm) {
    return (
      <span
        role="status"
        className={clsx(
          "inline-flex min-h-[44px] items-center justify-center rounded-12 border border-borda px-4 text-16 font-semibold text-texto-apoio",
          className,
        )}
      >
        Dia fechado às {formatarHora(fechadoEm)}
        {aoReabrir && !disabled && (
          <button
            type="button"
            onClick={aoReabrir}
            className="-my-1 ml-3 min-h-[40px] rounded-10 border border-borda-forte bg-fundo-trilho px-3 text-15 font-bold text-texto"
          >
            Reabrir
          </button>
        )}
      </span>
    );
  }

  if (confirmarZero) {
    // A confirmação não fica presa na largura do botão (124 px abaixo do posto, em CLASSE_FECHAR_DIA): ocupa a
    // linha inteira (`basis-full`, numa linha de título que quebra) ou a célula da grade (Montagem). Sem espaço
    // para tudo numa linha, a pergunta fica em cima e os dois botões juntos embaixo.
    return (
      <div
        role="group"
        aria-label="Confirmar fechamento com zero"
        className={clsx("flex flex-wrap items-center gap-2", className, "!max-w-none !basis-full !px-0")}
      >
        <span className="text-15 font-semibold text-atencao-claro">Fechar o dia com zero?</span>
        <span className="ml-auto flex gap-2">
          <Botao variante="contorno" altura={44} className={ALTURA_CONFIRMAR} onClick={() => setConfirmarZero(false)}>
            Cancelar
          </Botao>
          <Botao
            variante="atencao"
            altura={44}
            className={ALTURA_CONFIRMAR}
            onClick={() => {
              setConfirmarZero(false);
              aoFechar(true);
            }}
          >
            Fechar com zero
          </Botao>
        </span>
      </div>
    );
  }

  const segurando = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    comecar();
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={segurando}
      onPointerUp={parar}
      onPointerCancel={parar}
      onPointerLeave={parar}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
          e.preventDefault();
          comecar();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === "Enter" || e.key === " ") parar();
      }}
      onContextMenu={(e) => e.preventDefault()}
      className={clsx(
        "relative isolate inline-flex min-h-[44px] select-none items-center justify-center overflow-hidden rounded-12 border border-dashed px-4 text-16 font-semibold leading-tight",
        "touch-manipulation [-webkit-touch-callout:none] disabled:cursor-not-allowed disabled:opacity-40",
        tom === "mon" ? "border-setor-mon-borda-tracejada text-setor-mon-claro-2" : "border-borda-forte text-texto-apoio",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={clsx("absolute inset-y-0 left-0 -z-10", tom === "mon" ? "bg-setor-mon-fundo" : "bg-azulejo-botao")}
        style={{ width: `${Math.round(progresso * 100)}%` }}
      />
      Fechar dia… (segurar 2&nbsp;s)
    </button>
  );
}
