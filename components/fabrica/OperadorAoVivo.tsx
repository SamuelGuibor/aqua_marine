"use client";

import { useModoSetor } from "@/components/casca/ModoSetor";
import { textoDaRejeicao, useSetorAoVivo } from "@/hooks/useSetorAoVivo";
import type { EstadoDoSetor } from "@/lib/consultas/setor";

import { PainelInjetora } from "./PainelInjetora";
import { PainelTeste } from "./PainelTeste";

// Miolo ao vivo da Injetora e do Teste & Embalagem (SCRUM-49 e SCRUM-56): lê o estado do setor a cada 15 s,
// aplica cada toque na hora (estado otimista) e o manda pelo sync. A primeira pintura usa o estado que o
// servidor leu ao montar a página (sem esqueleto). O setor e o modo só leitura vêm da casca (`useModoSetor`).

export type OperadorAoVivoProps = {
  inicial: EstadoDoSetor | null;
};

const INTERVALO_MS = 15_000;

export function OperadorAoVivo({ inicial }: OperadorAoVivoProps) {
  const { setor, somenteLeitura } = useModoSetor();
  const vivo = useSetorAoVivo(setor, INTERVALO_MS, { inicial, somenteLeitura });
  const aviso = vivo.rejeicao ? textoDaRejeicao(vivo.rejeicao) : null;

  if (!vivo.estado) {
    return (
      <div
        role="status"
        className="flex min-h-[160px] flex-1 items-center justify-center rounded-16 border border-dashed border-borda-forte px-4 text-center text-18 font-semibold text-texto-apoio"
      >
        {vivo.erro ? "Sem conexão com o servidor. Tentando de novo…" : "Carregando a produção…"}
      </div>
    );
  }

  return setor === "tes" ? (
    <PainelTeste estado={vivo.estado} enviar={vivo.enviar} somenteLeitura={somenteLeitura} aviso={aviso} />
  ) : (
    <PainelInjetora estado={vivo.estado} enviar={vivo.enviar} somenteLeitura={somenteLeitura} aviso={aviso} />
  );
}
