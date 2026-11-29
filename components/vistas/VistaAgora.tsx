"use client";

import { useState } from "react";

import { Esqueleto, EstadoErro } from "@/components/base";
import { CabecalhoAgora } from "@/components/rh/agora/CabecalhoAgora";
import {
  etapasDoAgora,
  type FiltroMedida,
  type IdNumero,
  legendaDaMeta,
  numerosDeHoje,
  opcoesDeMedida,
} from "@/components/rh/agora/contas";
import { CartaoEtapa } from "@/components/rh/agora/Etapas";
import { NumerosDeHoje } from "@/components/rh/agora/Numeros";
import { paineisDoAgora, tempoDaInjetora } from "@/components/rh/agora/paineis";
import { SecaoSetores, TelaCheiaSetor } from "@/components/rh/agora/Setores";
import { useHoraDoServidor } from "@/components/rh/agora/useHoraDoServidor";
import { abrirPainelRH } from "@/components/rh/NavegacaoRH";
import type { AgoraRH } from "@/lib/consultas/agora-rh";
import type { SetorId } from "@/lib/dominio/tablets";
import { cores } from "@/lib/tema/tokens";

// RH · Agora (SCRUM-67 e SCRUM-68), quadros RH2-Agora-*. Vista: recebe os dados prontos e o filtro e o setor em
// foco (a página liga os dois à URL; a galeria, a um estado local). Ordem: título e filtro · Produção hoje ·
// Números de hoje · Setores. A página do RH rola na vertical em todas as larguras (casca do RH).

export type VistaAgoraProps = {
  /** `null` = ainda sem leitura (carregando, ou a primeira leitura falhou). */
  dados: AgoraRH | null;
  /** A última leitura falhou (os números ficam como estavam). */
  falhou: boolean;
  /** Hora (ISO) da última leitura que deu certo. */
  lidoEm: string | null;
  medida: FiltroMedida;
  aoMudarMedida?: (m: FiltroMedida) => void;
  setor: SetorId | null;
  aoMudarSetor?: (s: SetorId | null) => void;
  /** Galeria: a hora não anda e a folha/dica começam abertas. */
  horaFixa?: boolean;
  folhaInicial?: boolean;
  dicaInicial?: IdNumero | null;
};

const MEDIDAS_PADRAO = opcoesDeMedida({
  medidas: [2, 3, 4, 5].map((m, i) => ({ id: i + 1, comprimentoM: m, areaM2: m / 2, ordem: i + 1 })),
});

function Carregando() {
  return (
    <>
      <section aria-label="Produção hoje" className="flex flex-col gap-3">
        <Esqueleto forma="titulo" className="w-48" />
        <div className="flex flex-col gap-4 tablet:grid tablet:grid-cols-3 tablet:gap-7 pc:gap-9">
          {[0, 1, 2].map((i) => (
            <Esqueleto key={i} forma="cartao" className="h-[76px] tablet:h-[200px] pc:h-[250px]" rotulo="Carregando a etapa" />
          ))}
        </div>
      </section>
      <div className="grid grid-cols-2 gap-2.5 tablet:grid-cols-4 tablet:gap-3.5">
        {[0, 1, 2, 3].map((i) => (
          <Esqueleto key={i} forma="bloco" className="h-[124px]" rotulo="Carregando o número" />
        ))}
      </div>
      <div className="hidden grid-cols-1 gap-3.5 tablet:grid pc:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Esqueleto key={i} forma="cartao" className="h-[360px]" rotulo="Carregando o setor" />
        ))}
      </div>
    </>
  );
}

export function VistaAgora({
  dados,
  falhou,
  lidoEm,
  medida,
  aoMudarMedida,
  setor,
  aoMudarSetor,
  horaFixa,
  folhaInicial = false,
  dicaInicial = null,
}: VistaAgoraProps) {
  const [folha, setFolha] = useState(folhaInicial);
  const [dica, setDica] = useState<IdNumero | null>(dicaInicial);
  const agoraMs = useHoraDoServidor(dados?.atualizadoEm ?? null, horaFixa);

  const cabecalho = (
    <CabecalhoAgora
      dia={dados?.dia ?? null}
      lidoEm={lidoEm}
      falhou={falhou}
      opcoes={dados ? opcoesDeMedida(dados.detalhe) : MEDIDAS_PADRAO}
      medida={medida}
      aoMudarMedida={aoMudarMedida}
      folhaAberta={folha}
      aoMudarFolha={setFolha}
    />
  );

  if (!dados) {
    return (
      <>
        {cabecalho}
        {falhou ? (
          <EstadoErro titulo="Não foi possível ler a produção de agora" texto="A tela tenta de novo sozinha a cada 5 segundos." />
        ) : (
          <Carregando />
        )}
      </>
    );
  }

  const etapas = etapasDoAgora(dados, medida, agoraMs);
  const alternar = (s: SetorId) => aoMudarSetor?.(setor === s ? null : s);
  const doPainel = { paineis: paineisDoAgora(dados, medida), etapas, tempo: tempoDaInjetora(dados, agoraMs) };

  return (
    <>
      {cabecalho}
      <section aria-labelledby="rh-agora-producao" className="flex flex-col gap-3">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="rh-agora-producao" className="text-20 font-bold">
            Produção hoje
          </h2>
          <button
            type="button"
            aria-haspopup="dialog"
            title="Abrir metas"
            onClick={() => abrirPainelRH("metas")}
            className="h-toque inline-flex items-center gap-2 rounded-8 px-1.5 text-14 text-texto-apoio hover:text-texto hover:underline"
          >
            <span
              aria-hidden="true"
              className="size-[18px] shrink-0 rounded-full"
              style={{
                background: `conic-gradient(${cores.texto.apoio} 0 30%, ${cores.borda.controle} 30% 100%)`,
                WebkitMaskImage: "radial-gradient(farthest-side, transparent 52%, #000 56%)",
                maskImage: "radial-gradient(farthest-side, transparent 52%, #000 56%)",
              }}
            />
            {legendaDaMeta(dados)}
          </button>
        </div>
        <div className="flex flex-col gap-4 tablet:grid tablet:grid-cols-3 tablet:gap-7 pc:gap-9">
          {etapas.map((e, i) => (
            <CartaoEtapa
              key={e.setorId}
              etapa={e}
              selecionada={setor === e.setorId}
              ultima={i === etapas.length - 1}
              aoTocar={() => alternar(e.setorId)}
            />
          ))}
        </div>
      </section>
      <NumerosDeHoje numeros={numerosDeHoje(dados, medida)} dica={dica} aoMudarDica={setDica} />
      <SecaoSetores dados={doPainel} setor={setor} aoMudarSetor={aoMudarSetor} />
      <TelaCheiaSetor dados={doPainel} setor={setor} aoMudarSetor={aoMudarSetor} />
    </>
  );
}
