"use client";

import { CabecalhoOperador, type CabecalhoOperadorProps } from "@/components/casca/CabecalhoOperador";
import { MioloOperador } from "@/components/casca/CascaOperador";
import { estiloDoSetor } from "@/components/casca/cores";
import { ROTA_SETOR } from "@/lib/dominio/tablets";

// Casca do operador na galeria (SCRUM-45): a barra do setor e o miolo "Em construção", com valores fixos.
// Client: o "Pausar" da galeria recebe uma ação vazia (função não passa do servidor para o cliente).
// A tela real é `TelaDoSetor` (components/casca), que confere o vínculo e lê a situação do setor.

export type VistaCascaOperadorProps = Omit<CabecalhoOperadorProps, "aoPausar" | "hrefHistorico"> & {
  /** Mostra o "Pausar" (no sistema, quem passa a ação é o card de pausa, SCRUM-60). */
  comPausar?: boolean;
};

const semAcao = () => {};

export function VistaCascaOperador({ comPausar, ...barra }: VistaCascaOperadorProps) {
  return (
    <div className="casca-cabe casca-operador bg-fundo text-texto" style={estiloDoSetor(barra.setor)}>
      <CabecalhoOperador
        {...barra}
        hrefHistorico={`${ROTA_SETOR[barra.setor]}/historico`}
        aoPausar={comPausar ? semAcao : undefined}
      />
      <MioloOperador somenteLeitura={Boolean(barra.somenteLeitura)} />
    </div>
  );
}
