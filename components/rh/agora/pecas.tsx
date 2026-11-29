import clsx from "clsx";

import { Icone } from "@/components/base";
import type { SetorId } from "@/lib/dominio/tablets";
import { cores } from "@/lib/tema/tokens";

import type { EstadoDoSetorRH } from "./contas";

// Peças pequenas da tela RH · Agora (SCRUM-67/68), usadas pelos cartões de etapa e pelos painéis dos setores.

export const COR_SETOR: Record<SetorId, string> = {
  inj: cores.setor.inj.DEFAULT,
  mon: cores.setor.mon.DEFAULT,
  tes: cores.setor.tes.DEFAULT,
};

export const COR_SETOR_CLARA: Record<SetorId, string> = {
  inj: cores.setor.inj.claro,
  mon: cores.setor.mon.claro,
  tes: cores.setor.tes.claro,
};

const TOM = {
  boa: { texto: "text-boa-claro", ponto: "bg-boa" },
  atencao: { texto: "text-atencao-claro", ponto: "bg-atencao" },
  neutro: { texto: "text-texto-apoio", ponto: "bg-borda-forte" },
} as const;

/** Ponto (ou alerta) + texto do estado do setor. A cor nunca informa sozinha. */
export function EstadoSetor({ estado, className }: { estado: EstadoDoSetorRH; className?: string }) {
  const tom = TOM[estado.tom];
  return (
    <span
      title={estado.texto}
      className={clsx("inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap text-14 font-bold", tom.texto, className)}
    >
      {estado.alerta ? (
        <Icone nome="alerta" tamanho={16} />
      ) : (
        <span aria-hidden="true" className={clsx("size-2 shrink-0 rounded-full", tom.ponto)} />
      )}
      <span className="min-w-0 truncate">{estado.texto}</span>
    </span>
  );
}

/** Chip da etapa: "3 m 76", "pacotes 12"; tracejado "sem produção" / "sem 2 m". */
export function ChipEtapa({ rotulo, valor, vazio }: { rotulo: string; valor?: string; vazio?: boolean }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border bg-fundo px-2.5 py-1 text-14",
        vazio ? "border-dashed border-borda text-texto-apoio" : "border-borda text-texto-2",
      )}
    >
      <span>{rotulo}</span>
      {valor && <b className="text-texto-branco">{valor}</b>}
    </span>
  );
}
