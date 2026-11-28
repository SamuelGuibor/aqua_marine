import clsx from "clsx";

// Barra simples de progresso (SCRUM-28). Server Component, sem JavaScript.
// O preenchimento trava entre 0 e 100; quem chama passa o percentual já calculado (lib/dominio/metas).

const ALTURAS = {
  6: "h-1.5",
  8: "h-2",
  10: "h-2.5",
  16: "h-4",
} as const;

export type BarraProgressoProps = {
  /** Percentual de 0 a 100 (fora disso trava; inválido vira 0). */
  pct: number | null;
  /**
   * Cor do preenchimento: classe do tema ("bg-boa", "bg-setor-mon") ou valor CSS
   * ("var(--setor)", um token de lib/tema/tokens). Padrão "bg-acao".
   */
  cor?: string;
  altura?: keyof typeof ALTURAS;
  /** Descrição completa para leitor de tela, ex.: "Injetora: 76 de 270, 28% da meta". */
  rotulo: string;
  className?: string;
};

export function travarPct(pct: number | null): number {
  if (pct === null || !Number.isFinite(pct)) return 0;
  return Math.min(100, Math.max(0, pct));
}

export function BarraProgresso({ pct, cor = "bg-acao", altura = 8, rotulo, className }: BarraProgressoProps) {
  const preenchido = travarPct(pct);
  const ehClasse = cor.startsWith("bg-");
  return (
    <div
      role="progressbar"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(preenchido)}
      className={clsx("w-full overflow-hidden rounded-full bg-fundo-trilho", ALTURAS[altura], className)}
    >
      <div
        className={clsx("h-full rounded-full", ehClasse && cor)}
        style={{ width: `${preenchido}%`, ...(ehClasse ? {} : { backgroundColor: cor }) }}
      />
    </div>
  );
}
