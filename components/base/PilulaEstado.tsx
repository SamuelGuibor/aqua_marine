import clsx from "clsx";

// Ponto + palavra. A cor nunca informa sozinha: sempre há o texto.
// Texto longo corta com reticências (o texto inteiro fica no title).

export type EstadoPilula =
  | "rodando"
  | "pausado"
  | "parada-sem-motivo"
  | "sem-producao"
  | "fechado"
  | "vinculado"
  | "aguardando"
  | "ativa"
  | "configurar"
  // Botão ESP32 (SCRUM-89).
  | "funcionando"
  | "sem-sinal"
  | "nunca-conectou"
  | "desativado";

const ESTILO: Record<EstadoPilula, { caixa: string; ponto: string; texto: string }> = {
  rodando: { caixa: "bg-boa-fundo text-boa-claro", ponto: "bg-boa", texto: "Rodando" },
  pausado: { caixa: "bg-atencao-fundo text-atencao-claro", ponto: "bg-atencao", texto: "Pausado" },
  "parada-sem-motivo": {
    caixa: "bg-atencao text-atencao-sobre",
    ponto: "bg-atencao-sobre",
    texto: "Parada · sem motivo",
  },
  "sem-producao": {
    caixa: "bg-azulejo-botao text-texto-apoio",
    ponto: "bg-borda-forte",
    texto: "Sem produção hoje",
  },
  fechado: { caixa: "bg-azulejo-botao text-texto-2", ponto: "bg-texto-apoio", texto: "Dia fechado" },
  vinculado: { caixa: "bg-boa-fundo text-boa-claro", ponto: "bg-boa", texto: "Vinculado" },
  aguardando: {
    caixa: "bg-atencao-fundo text-atencao-claro",
    ponto: "bg-atencao",
    texto: "Aguardando vínculo",
  },
  ativa: { caixa: "bg-boa-fundo text-boa-claro", ponto: "bg-boa", texto: "Ativa" },
  configurar: { caixa: "bg-atencao-fundo text-atencao-claro", ponto: "bg-atencao", texto: "Configurar" },
  funcionando: { caixa: "bg-boa-fundo text-boa-claro", ponto: "bg-boa", texto: "Funcionando" },
  "sem-sinal": { caixa: "bg-atencao-fundo text-atencao-claro", ponto: "bg-atencao", texto: "Sem sinal" },
  "nunca-conectou": { caixa: "bg-azulejo-botao text-texto-apoio", ponto: "bg-borda-forte", texto: "Nunca conectou" },
  desativado: { caixa: "bg-azulejo-botao text-texto-apoio", ponto: "bg-borda-forte", texto: "Desativado" },
};

export const TEXTO_DO_ESTADO = Object.fromEntries(
  Object.entries(ESTILO).map(([estado, { texto }]) => [estado, texto]),
) as Record<EstadoPilula, string>;

const TAMANHO = { 14: "text-14", 15: "text-15", 16: "text-16" } as const;

export type PilulaEstadoProps = {
  estado: EstadoPilula;
  /** Substitui a palavra padrão (ex.: "Pausado · Manutenção · Troca de molde"). */
  texto?: string;
  tamanho?: keyof typeof TAMANHO;
  /** Ponto pulsando (rodando ao vivo). Some com prefers-reduced-motion. */
  pulsando?: boolean;
  className?: string;
};

export function PilulaEstado({
  estado,
  texto,
  tamanho = 14,
  pulsando,
  className,
}: PilulaEstadoProps) {
  const estilo = ESTILO[estado];
  const palavra = texto ?? estilo.texto;
  return (
    <span
      title={palavra}
      className={clsx(
        "inline-flex min-w-0 max-w-full items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 font-bold leading-tight",
        estilo.caixa,
        TAMANHO[tamanho],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={clsx("h-2 w-2 shrink-0 rounded-full", estilo.ponto, pulsando && "animate-pulse")}
      />
      <span className="min-w-0 truncate">{palavra}</span>
    </span>
  );
}
