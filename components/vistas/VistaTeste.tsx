"use client";

import { MioloOperador } from "@/components/casca/CascaOperador";
import { ProvedorModoSetor } from "@/components/casca/ModoSetor";
import { SetorComPausa } from "@/components/pausa/SetorComPausa";
import { estiloDoSetor } from "@/components/casca/cores";
import { PainelTeste } from "@/components/fabrica/PainelTeste";
import { useEnvioLocal } from "@/components/fabrica/useEnvioLocal";
import type { NovoItem } from "@/hooks/useSetorAoVivo";
import type { EstadoDoSetor } from "@/lib/consultas/setor";
import { ROTA_SETOR } from "@/lib/dominio/tablets";

// Teste & Embalagem · operador (SCRUM-56, 57, 59), quadros Tela-Teste-*: a casca do operador com o miolo do Teste.
// Vista pura: recebe o estado do setor e a função `enviar` (não busca dados). A página real é
// /fabrica/teste-embalagem (`TelaDoSetor` + `MioloOperadorDoSetor`); a galeria usa `VistaTesteDeExemplo`.

export type VistaTesteProps = {
  estado: EstadoDoSetor;
  enviar: (novo: NovoItem) => unknown;
  /** Sessão de RH/Admin: registro desabilitado e o azulejo de OP vira link para /rh/pedidos. */
  somenteLeitura?: boolean;
  aviso?: string | null;
  agoraFixo?: string;
  dataFixa?: string;
  horaFixa?: string;
  confirmacaoInicial?: number | null;
  /** Abre com a confirmação "Fechar o dia com zero?" (total zero). */
  confirmandoZeroInicial?: boolean;
  /** Galeria: abre com o aviso de pausa manual (Pausar). */
  pausaManualInicial?: boolean;
  /** Placas por pacote do aparelho, fixas na galeria (sem localStorage). */
  placasPorPacoteInicial?: number;
};

export function VistaTeste({
  estado,
  enviar,
  somenteLeitura = false,
  aviso,
  agoraFixo,
  dataFixa,
  horaFixa,
  confirmacaoInicial,
  confirmandoZeroInicial,
  placasPorPacoteInicial,
  pausaManualInicial,
}: VistaTesteProps) {
  return (
    <div className="casca-cabe casca-operador bg-fundo text-texto" style={estiloDoSetor("tes")}>
      <ProvedorModoSetor valor={{ setor: "tes", somenteLeitura }}>
        <SetorComPausa
          estado={estado}
          enviar={enviar}
          agoraFixo={agoraFixo}
          manualInicial={pausaManualInicial}
          barra={{ setor: "tes", somenteLeitura, hrefHistorico: `${ROTA_SETOR.tes}/historico`, dataFixa, horaFixa }}
        >
          <MioloOperador somenteLeitura={somenteLeitura}>
            <PainelTeste
              estado={estado}
              enviar={enviar}
              somenteLeitura={somenteLeitura}
              aviso={aviso}
              agoraFixo={agoraFixo}
              confirmacaoInicial={confirmacaoInicial}
              confirmandoZeroInicial={confirmandoZeroInicial}
              placasPorPacoteInicial={placasPorPacoteInicial}
            />
          </MioloOperador>
        </SetorComPausa>
      </ProvedorModoSetor>
    </div>
  );
}

export type VistaTesteDeExemploProps = Omit<VistaTesteProps, "enviar">;

/** Galeria: cada toque é aplicado por cima do estado de exemplo (sem rede). */
export function VistaTesteDeExemplo({ estado, ...resto }: VistaTesteDeExemploProps) {
  const local = useEnvioLocal(estado, resto.agoraFixo);
  return <VistaTeste {...resto} estado={local.estado} enviar={local.enviar} />;
}
