"use client";

import { CabecalhoOperador } from "@/components/casca/CabecalhoOperador";
import { MioloOperador } from "@/components/casca/CascaOperador";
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
  /** Placas por pacote do aparelho, fixas na galeria (sem localStorage). */
  placasPorPacoteInicial?: number;
};

const semAcao = () => {};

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
}: VistaTesteProps) {
  return (
    <div className="casca-cabe casca-operador bg-fundo text-texto" style={estiloDoSetor("tes")}>
      <CabecalhoOperador
        setor="tes"
        situacao={estado.situacao}
        somenteLeitura={somenteLeitura}
        hrefHistorico={`${ROTA_SETOR.tes}/historico`}
        aoPausar={semAcao}
        dataFixa={dataFixa}
        horaFixa={horaFixa}
      />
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
    </div>
  );
}

export type VistaTesteDeExemploProps = Omit<VistaTesteProps, "enviar">;

/** Galeria: cada toque é aplicado por cima do estado de exemplo (sem rede). */
export function VistaTesteDeExemplo({ estado, ...resto }: VistaTesteDeExemploProps) {
  const local = useEnvioLocal(estado, resto.agoraFixo);
  return <VistaTeste {...resto} estado={local.estado} enviar={local.enviar} />;
}
