"use client";

import { type ReactNode, useState } from "react";

import { Esqueleto, EstadoErro } from "@/components/base";
import { CabecalhoPausas } from "@/components/rh/pausas/CabecalhoPausas";
import {
  barrasPorMotivo,
  type FiltrosPausas,
  type IdNumeroPausa,
  linhaDoTempoDeHoje,
  linhasDoRegistro,
  notaDoRegistro,
  numerosDasPausas,
  type Periodo,
  setoresAgora,
} from "@/components/rh/pausas/contas";
import { LinhaDoTempoHoje, NumerosPausas, RegistroPausas, SetoresAgora, TempoPorMotivo } from "@/components/rh/pausas/Secoes";
import { useHoraDoServidor } from "@/components/rh/agora/useHoraDoServidor";
import type { ResumoAgora } from "@/lib/consultas/agora";
import type { DadosPausasRH } from "@/lib/consultas/pausas-rh";
import { CHAVE_SEM_MOTIVO } from "@/lib/dominio/pausas-resumo";
import type { SetorId } from "@/lib/dominio/tablets";

// RH · Pausas (SCRUM-77/78/79), quadros RH2-Pausas-*. Vista: recebe a leitura, o resumo ao vivo dos setores e os
// filtros (a página liga à URL; a galeria, a um estado local). Ordem: cabeçalho · Setores agora · números ·
// tempo por motivo | linha do tempo (lado a lado no PC, 1fr / 1,35fr) · registro. A página rola em todas as larguras.

export type VistaPausasProps = {
  /** `null` = ainda sem leitura (carregando) ou a leitura falhou. */
  dados: DadosPausasRH | null;
  /** Resumo ao vivo de /api/agora; `null` usa o da leitura. */
  resumo?: ResumoAgora | null;
  falhou?: boolean;
  filtros: FiltrosPausas;
  aoMudarFiltros?: (f: Partial<FiltrosPausas>) => void;
  /** "Classificar" / "Trocar motivo" numa linha. */
  aoClassificar?: (pausaId: string) => void;
  aoAbrirMotivos?: () => void;
  /** Confirmação depois de salvar ("Regras salvas", "Motivo salvo"). */
  aviso?: string | null;
  /** Galeria: a hora não anda e a folha/dica começam abertas. */
  horaFixa?: boolean;
  folhaInicial?: boolean;
  dicaInicial?: IdNumeroPausa | null;
  /** Painéis (Classificar, Motivos e regras) por cima. */
  children?: ReactNode;
};

const NADA = () => {};

function Carregando() {
  return (
    <>
      <div className="flex flex-col gap-3 tablet:grid tablet:grid-cols-3 tablet:gap-3.5">
        {[0, 1, 2].map((i) => (
          <Esqueleto key={i} forma="bloco" className="h-[132px]" rotulo="Carregando o setor" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5 tablet:grid-cols-4 tablet:gap-3.5">
        {[0, 1, 2, 3].map((i) => (
          <Esqueleto key={i} forma="bloco" className="h-[124px]" rotulo="Carregando o número" />
        ))}
      </div>
      <Esqueleto forma="cartao" className="h-[320px]" rotulo="Carregando o registro" />
    </>
  );
}

export function VistaPausas({
  dados,
  resumo,
  falhou = false,
  filtros,
  aoMudarFiltros,
  aoClassificar,
  aoAbrirMotivos,
  aviso,
  horaFixa,
  folhaInicial = false,
  dicaInicial = null,
  children,
}: VistaPausasProps) {
  const [folha, setFolha] = useState(folhaInicial);
  const [dica, setDica] = useState<IdNumeroPausa | null>(dicaInicial);
  const vivo = resumo ?? dados?.resumo ?? null;
  const agoraMs = useHoraDoServidor(vivo?.atualizadoEm ?? dados?.atualizadoEm ?? null, horaFixa);

  // Trocar período ou setor tira o filtro de motivo.
  const mudar = (f: { periodo?: Periodo; setor?: SetorId | null }) => aoMudarFiltros?.({ ...f, motivo: null });
  const abrirMotivos = aoAbrirMotivos ?? NADA;

  const cabecalho = (
    <CabecalhoPausas
      dados={dados}
      agoraMs={agoraMs}
      filtros={filtros}
      aoMudarFiltros={mudar}
      aoAbrirMotivos={abrirMotivos}
      folhaAberta={folha}
      aoMudarFolha={setFolha}
    />
  );

  if (!dados) {
    return (
      <>
        {cabecalho}
        {falhou ? <EstadoErro titulo="Não foi possível ler as pausas" texto="Recarregue a página para tentar de novo." /> : <Carregando />}
      </>
    );
  }

  const { periodo, setor, motivo } = filtros;
  const linhas = linhasDoRegistro(dados, filtros, agoraMs);
  const nomeMotivo = motivo === CHAVE_SEM_MOTIVO ? "Sem motivo" : (dados.config.categorias.find((c) => c.id === motivo)?.nome ?? null);

  return (
    <>
      {cabecalho}
      {aviso && (
        <p role="status" className="rounded-12 border border-boa-borda bg-boa-fundo px-4 py-2.5 text-15 font-semibold text-boa-claro">
          {aviso}
        </p>
      )}
      <div className="grid min-w-0 grid-cols-1 gap-[18px] tablet:gap-[22px] pc:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div className="min-w-0 pc:col-span-2">
          <SetoresAgora cartoes={setoresAgora(vivo, dados, setor, agoraMs)} />
        </div>
        <div className="min-w-0 pc:col-span-2">
          <NumerosPausas numeros={numerosDasPausas(dados, periodo, setor, agoraMs)} dica={dica} aoMudarDica={setDica} />
        </div>
        <TempoPorMotivo barras={barrasPorMotivo(dados, periodo, setor, agoraMs)} motivo={motivo} aoMudarMotivo={(m) => aoMudarFiltros?.({ motivo: m })} />
        <LinhaDoTempoHoje linha={linhaDoTempoDeHoje(dados, setor, agoraMs)} />
        <div className="min-w-0 pc:col-span-2">
          <RegistroPausas
            linhas={linhas}
            nota={notaDoRegistro(dados, filtros, linhas.length, agoraMs)}
            chipMotivo={nomeMotivo}
            aoTirarMotivo={() => aoMudarFiltros?.({ motivo: null })}
            aoClassificar={aoClassificar}
          />
        </div>
      </div>
      {/* Folga de baixo no celular: 168 px no total com a da casca (104), como em Pedidos (77 "Por largura"). */}
      <div aria-hidden="true" data-folga-celular className="h-16 tablet:hidden" />
      {children}
    </>
  );
}
