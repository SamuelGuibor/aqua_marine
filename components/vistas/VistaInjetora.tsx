"use client";

import { MioloOperador } from "@/components/casca/CascaOperador";
import { ProvedorModoSetor } from "@/components/casca/ModoSetor";
import { SetorComPausa } from "@/components/pausa/SetorComPausa";
import { estiloDoSetor } from "@/components/casca/cores";
import { PainelInjetora } from "@/components/fabrica/PainelInjetora";
import { useEnvioLocal } from "@/components/fabrica/useEnvioLocal";
import type { NovoItem } from "@/hooks/useSetorAoVivo";
import type { EstadoDoSetor } from "@/lib/consultas/setor";
import { ROTA_SETOR } from "@/lib/dominio/tablets";

// Injetora · operador (SCRUM-49, 50, 52), quadros Tela-Injetora-*: a casca do operador com o miolo da Injetora.
// Vista pura: recebe o estado do setor e a função `enviar` (não busca dados). A página real é
// /fabrica/injetora (`TelaDoSetor` + `MioloOperadorDoSetor`); a galeria usa `VistaInjetoraDeExemplo`.

export type VistaInjetoraProps = {
  estado: EstadoDoSetor;
  enviar: (novo: NovoItem) => unknown;
  /** Sessão de RH/Admin sem tablet do setor: etiqueta "Só leitura" e registro desabilitado. */
  somenteLeitura?: boolean;
  /** Recusa do servidor, na caixa "Último registro". */
  aviso?: string | null;
  /** Hora parada (ISO) para tempo do lote, tempo ativo e previsão. */
  agoraFixo?: string;
  /** Data e hora paradas da barra ("Terça, 03/11", "15:36"). */
  dataFixa?: string;
  horaFixa?: string;
  /** Abre com a confirmação de fechamento para esta medida. */
  confirmacaoInicial?: number | null;
  /** Abre com a confirmação "Fechar o dia com zero?" (total zero). */
  confirmandoZeroInicial?: boolean;
  /** Galeria: abre com o aviso de pausa manual (Pausar). */
  pausaManualInicial?: boolean;
};

export function VistaInjetora({
  estado,
  enviar,
  somenteLeitura = false,
  aviso,
  agoraFixo,
  dataFixa,
  horaFixa,
  confirmacaoInicial,
  confirmandoZeroInicial,
  pausaManualInicial,
}: VistaInjetoraProps) {
  return (
    <div className="casca-cabe casca-operador bg-fundo text-texto" style={estiloDoSetor("inj")}>
      <ProvedorModoSetor valor={{ setor: "inj", somenteLeitura }}>
        <SetorComPausa
          estado={estado}
          enviar={enviar}
          agoraFixo={agoraFixo}
          manualInicial={pausaManualInicial}
          barra={{ setor: "inj", sufixo: "Produção de placas", somenteLeitura, hrefHistorico: `${ROTA_SETOR.inj}/historico`, dataFixa, horaFixa }}
        >
          <MioloOperador somenteLeitura={somenteLeitura}>
            <PainelInjetora
              estado={estado}
              enviar={enviar}
              somenteLeitura={somenteLeitura}
              aviso={aviso}
              agoraFixo={agoraFixo}
              confirmacaoInicial={confirmacaoInicial}
              confirmandoZeroInicial={confirmandoZeroInicial}
            />
          </MioloOperador>
        </SetorComPausa>
      </ProvedorModoSetor>
    </div>
  );
}

export type VistaInjetoraDeExemploProps = Omit<VistaInjetoraProps, "enviar">;

/** Galeria: cada toque é aplicado por cima do estado de exemplo (sem rede). */
export function VistaInjetoraDeExemplo({ estado, ...resto }: VistaInjetoraDeExemploProps) {
  const local = useEnvioLocal(estado, resto.agoraFixo);
  return <VistaInjetora {...resto} estado={local.estado} enviar={local.enviar} />;
}
