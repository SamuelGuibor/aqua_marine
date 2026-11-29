import clsx from "clsx";
import type { ReactNode } from "react";

// Ícones das telas do RH (SCRUM-66/67/68), copiados dos quadros RH2-*. Mesmo traço do `Icone` da base
// (24×24, cor do texto); ficam aqui para não mexer no conjunto da base. Sempre enfeite (aria-hidden): o texto
// ao lado ou o aria-label do botão diz o que é.

const DESENHOS = {
  agora: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  desempenho: <path d="M3 3v18h18M8 17v-6M13 17V7M18 17v-4" />,
  pedidos: (
    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16zM3.27 6.96 12 12.01l8.73-5.05M12 22.08V12" />
  ),
  pausas: <path d="M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM10 15V9M14 15V9" />,
  metas: <path d="M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM12 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12zM12 10a2 2 0 1 0 0 4a2 2 0 1 0 0-4z" />,
  exportar: <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />,
  area: <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />,
  eficiencia: <path d="M12 14l4-4M3.34 19a10 10 0 1 1 17.32 0" />,
  aprovacao: <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3" />,
  info: <path d="M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM12 16v-4M12 8h.01" />,
  bandeja: (
    <path d="M22 12h-6l-2 3h-4l-2-3H2M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
  ),
  filtros: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  relogio: <path d="M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM12 6v6l4 2" />,
} satisfies Record<string, ReactNode>;

export type NomeIconeRH = keyof typeof DESENHOS;

export function IconeRH({
  nome,
  tamanho = 20,
  traco = 2,
  className,
}: {
  nome: NomeIconeRH;
  tamanho?: number;
  traco?: number;
  className?: string;
}) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={traco}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable={false}
      className={clsx("shrink-0", className)}
    >
      {DESENHOS[nome]}
    </svg>
  );
}
