"use client";

import { CabecalhoOperador, type CabecalhoOperadorProps } from "@/components/casca/CabecalhoOperador";

import { usePausa } from "./ProvedorPausa";

// A barra do setor ligada à pausa (SCRUM-60 e SCRUM-61): pílula `Rodando` / `Parada · sem motivo` (aviso aberto) /
// `Pausado · {motivo}`, e o botão `Pausar` que vira `Retomar` com pausa aberta. Com o dia fechado o botão some.

export type BarraDoSetorProps = Omit<CabecalhoOperadorProps, "situacao" | "aoPausar" | "rotuloPausar">;

export function BarraDoSetor({ textoSituacao, ...barra }: BarraDoSetorProps) {
  const p = usePausa();
  const s = p.situacao;
  const pausado = s?.tipo === "pausado";
  const texto = pausado ? `Pausado · ${s.texto}` : p.pilula === "rodando" ? textoSituacao : undefined;
  const semBotao = s?.tipo === "fechado" || !p.estado;
  return (
    <CabecalhoOperador
      {...barra}
      situacao={p.pilula}
      textoSituacao={texto}
      aoPausar={semBotao ? undefined : pausado ? p.retomar : p.abrirPausa}
      rotuloPausar={pausado ? "Retomar" : "Pausar"}
      iconePausar={pausado ? "play" : "pausa"}
    />
  );
}
