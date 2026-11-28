import clsx from "clsx";

// Linha do tempo vertical das etapas da OP (SCRUM-28). Server Component, sem JavaScript.
// Um ponto por etapa ligado por um traço; vertical em todas as larguras.
// Estado: "feita" (ponto azul), "cumprida" (ponto verde: a etapa chegou ao total, ex. pacotes atendidos)
// e "pendente" (ponto vazio tracejado). O estado também vai em texto para o leitor de tela.

export type EstadoEtapa = "feita" | "cumprida" | "pendente";

export type EtapaPedido = {
  /** "Pacotes atendidos". */
  nome: string;
  /** "100 de 100", "não registrada · [data]". */
  texto?: string;
  estado: EstadoEtapa;
};

export type EtapasPedidoProps = {
  etapas: EtapaPedido[];
  /** Nome da lista para o leitor de tela. Padrão "Etapas da OP". */
  rotulo?: string;
  /** Classe da borda do ponto, igual ao fundo onde a lista está. Padrão "border-nav" (painel da OP). */
  bordaPonto?: string;
  className?: string;
};

const PONTO: Record<EstadoEtapa, string> = {
  feita: "bg-acao-selecao border-[3px]",
  cumprida: "bg-boa border-[3px]",
  pendente: "border-2 border-dashed !border-texto-icone-fraco bg-nav",
};

const TEXTO_ESTADO: Record<EstadoEtapa, string> = {
  feita: "feita",
  cumprida: "concluída",
  pendente: "pendente",
};

export function EtapasPedido({ etapas, rotulo = "Etapas da OP", bordaPonto = "border-nav", className }: EtapasPedidoProps) {
  return (
    <ol aria-label={rotulo} className={clsx("relative flex w-full min-w-0 flex-col pl-1", className)}>
      {etapas.map((e, i) => {
        const ultima = i === etapas.length - 1;
        return (
          <li key={`${e.nome}-${i}`} className={clsx("relative grid grid-cols-[22px_minmax(0,1fr)] gap-3", !ultima && "pb-[18px]")}>
            {!ultima && <span aria-hidden="true" className="absolute -bottom-0.5 left-[10px] top-5 w-0.5 bg-borda" />}
            <span aria-hidden="true" className={clsx("relative z-[1] mt-px size-[22px] rounded-full", bordaPonto, PONTO[e.estado])} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-17 font-bold">
                {e.nome}
                <span className="sr-only">, {TEXTO_ESTADO[e.estado]}</span>
              </span>
              {e.texto && <span className="text-15 text-texto-apoio">{e.texto}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
