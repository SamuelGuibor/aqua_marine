"use client";

import clsx from "clsx";
import { useState } from "react";

import { Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { useModoSetor } from "@/components/casca/ModoSetor";
import { Sobreposicao } from "@/components/sobreposicao";
import type { CategoriaDePausa } from "@/lib/consultas/setor";
import type { SetorId } from "@/lib/dominio/tablets";
import { formatarHora } from "@/lib/formatar";
import {
  ESCOLHA_VAZIA,
  type Escolha,
  escolhaCompleta,
  EXEMPLO_DE_DESCRICAO,
  minutosDesde,
  resumoDaEscolha,
  subtituloDoAviso,
  tituloDoAviso,
} from "@/lib/tablet/pausa";

import { FluxoMotivo } from "./FluxoMotivo";
import { type ModoAviso, usePausa } from "./ProvedorPausa";

// Aviso de parada (SCRUM-60, `.pz` dos quadros Tela-*-Pausa): a caixa âmbar por cima da tela, em cima da
// `Sobreposicao` travada (sem X, sem Esc, sem fechar tocando fora; foco preso). Automático (triângulo): "A Injetora
// está parada há 12 min", os minutos andando; manual (Pausar): "Pausar a Injetora". Abre sempre sem nada escolhido.
// Forma: caixa central de 1040 (760 no tablet em pé) e tela cheia no celular; só o miolo rola.

export type AvisoParadaProps = {
  setor: SetorId;
  modo: ModoAviso;
  aberto: boolean;
  categorias: readonly CategoriaDePausa[];
  /** Automático: desde quando está parado (ISO) e o limite em minutos. */
  desde?: string;
  minutosLimite?: number;
  agoraMs: number;
  aoRegistrar: (e: Escolha) => void;
  /** "Não parou" (automático) ou "Cancelar" (manual). */
  aoDispensar: () => void;
};

const FOCO = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-texto";

export function AvisoParada({
  setor,
  modo,
  aberto,
  categorias,
  desde,
  minutosLimite = 0,
  agoraMs,
  aoRegistrar,
  aoDispensar,
}: AvisoParadaProps) {
  const [escolha, setEscolha] = useState<Escolha>(ESCOLHA_VAZIA);
  const auto = modo === "auto";
  const titulo = tituloDoAviso(setor, modo, desde ? minutosDesde(desde, agoraMs) : 0);
  const subtitulo = subtituloDoAviso(modo, formatarHora(auto && desde ? desde : new Date(agoraMs)), minutosLimite);
  const pronta = escolhaCompleta(categorias, escolha);

  return (
    <Sobreposicao
      aberta={aberto}
      aoFechar={() => {}}
      travada
      tom="atencao"
      forma={{ celular: "telaCheia", tablet: "caixa" }}
      largura={1040}
      titulo={titulo}
      cabecalho={(idTitulo) => (
        <header className="flex flex-none items-center gap-3 bg-atencao px-4 py-3.5 text-atencao-sobre tablet:gap-4 tablet:px-6 tablet:py-[18px]">
          <span
            aria-hidden="true"
            className="inline-flex h-11 w-11 flex-none items-center justify-center rounded-14 bg-atencao-sobre text-atencao-claro tablet:h-[52px] tablet:w-[52px]"
          >
            <Icone nome={auto ? "alerta" : "pausa"} tamanho={28} traco={2.4} />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={idTitulo} className="m-0 font-cond text-24 font-extrabold leading-[1.05] tablet:text-32">
              {titulo}
            </h2>
            <p className="m-0 text-15 font-semibold leading-snug tablet:text-17">{subtitulo}</p>
          </div>
        </header>
      )}
      rodape={
        <div className="flex w-full flex-wrap items-center gap-3 tablet:flex-nowrap">
          <p aria-live="polite" className="m-0 min-w-0 basis-full text-16 font-semibold leading-snug text-atencao-claro-2 tablet:flex-1 tablet:basis-auto">
            {resumoDaEscolha(categorias, escolha)}
          </p>
          <button
            type="button"
            onClick={aoDispensar}
            className={clsx(
              "h-16 min-w-0 flex-1 rounded-14 border border-atencao-borda-botao px-3 text-18 font-bold text-atencao-claro-2 tablet:flex-none tablet:px-6",
              FOCO,
              EFEITO_TOQUE,
            )}
          >
            {auto ? "Não parou" : "Cancelar"}
          </button>
          <button
            type="button"
            disabled={!pronta}
            onClick={() => aoRegistrar(escolha)}
            className={clsx(
              "h-16 min-w-0 flex-1 rounded-14 px-3 font-cond text-21 font-extrabold tablet:flex-none tablet:px-8 tablet:text-24",
              pronta ? clsx("bg-atencao text-atencao-sobre", EFEITO_TOQUE) : "cursor-default bg-atencao-divisor text-atencao-desabilitado",
              FOCO,
            )}
          >
            Registrar pausa
          </button>
        </div>
      }
    >
      <FluxoMotivo categorias={categorias} valor={escolha} aoMudar={setEscolha} exemplo={EXEMPLO_DE_DESCRICAO[setor]} />
    </Sobreposicao>
  );
}

/** O aviso da tela de setor, ligado ao provedor. Uma `key` por abertura: abre sempre sem nada escolhido. */
export function AvisoParadaDoSetor() {
  const { setor } = useModoSetor();
  const p = usePausa();
  const parado = p.situacao?.tipo === "parado_sem_motivo" ? p.situacao : null;
  return (
    <AvisoParada
      key={p.aviso?.chave ?? "fechado"}
      setor={setor}
      modo={p.aviso?.modo ?? "manual"}
      aberto={p.aviso !== null}
      categorias={p.categorias}
      desde={parado?.desde}
      minutosLimite={parado?.minutosLimite}
      agoraMs={p.agoraMs}
      aoRegistrar={p.registrar}
      aoDispensar={p.aviso?.modo === "auto" ? p.naoParou : p.cancelar}
    />
  );
}
