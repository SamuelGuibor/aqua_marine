"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { useModoSetor } from "@/components/casca/ModoSetor";
import type { NovoItem } from "@/hooks/useSetorAoVivo";
import { novoId } from "@/hooks/useSetorAoVivo";
import type { SituacaoSetor } from "@/lib/consultas/agora";
import type { CategoriaDePausa, EstadoDoSetor } from "@/lib/consultas/setor";
import { type Escolha, pausaNoAparelho, type PausaNoAparelho } from "@/lib/tablet/pausa";

import { ContextoAvisoDeToque } from "./contexto";

// A pausa da tela de setor (SCRUM-60 e SCRUM-61), igual em Injetora, Montagem e Teste & Embalagem. Guarda o que a
// barra (pílula, Pausar/Retomar), a faixa amarela e o aviso de parada mostram, e manda as operações pelo `enviar`
// (o sync na página; um estado local na galeria). O aviso automático abre sozinho quando a conta do aparelho
// (`pausaNoAparelho`, com o relógio do servidor) passa do limite; o miolo avisa cada +1 pelo `ContextoAvisoDeToque`.
// Sessão de RH/Admin (só leitura): nada de aviso; a faixa aparece sem o Retomar.

export type ModoAviso = "auto" | "manual";

export type Pausa = {
  /** O estado lido (com as pendentes aplicadas); `null` até a primeira leitura. */
  estado: EstadoDoSetor | null;
  somenteLeitura: boolean;
  /** Relógio do servidor (ms), andando a cada segundo. */
  agoraMs: number;
  /** A conta do aparelho agora. */
  situacao: PausaNoAparelho | null;
  /** A situação para a pílula da barra. */
  pilula: SituacaoSetor;
  categorias: CategoriaDePausa[];
  /** Aviso aberto e em qual modo; `null` fechado. */
  aviso: { modo: ModoAviso; chave: string } | null;
  abrirPausa: () => void;
  retomar: () => void;
  registrar: (e: Escolha) => void;
  naoParou: () => void;
  cancelar: () => void;
};

const Contexto = createContext<Pausa | null>(null);

export function usePausa(): Pausa {
  const p = useContext(Contexto);
  if (!p) throw new Error("usePausa fora de um ProvedorPausa.");
  return p;
}

export type ProvedorPausaProps = {
  estado: EstadoDoSetor | null;
  enviar: (novo: NovoItem) => unknown;
  /** Galeria: hora parada (ISO); o relógio não anda. */
  agoraFixo?: string;
  /** Galeria: abre com o aviso manual. */
  manualInicial?: boolean;
  children: ReactNode;
};

const PASSO_MS = 1_000;

/** Relógio do servidor: a hora do estado lido mais o tempo que passou no aparelho desde a leitura. */
function useRelogioDoServidor(atualizadoEm: string | null, fixo?: string): number {
  const [agora, setAgora] = useState(() => Date.parse(fixo ?? atualizadoEm ?? "1970-01-01T00:00:00Z"));
  const desvio = useRef(0);
  useEffect(() => {
    if (atualizadoEm) desvio.current = Date.parse(atualizadoEm) - Date.now();
  }, [atualizadoEm]);
  useEffect(() => {
    if (fixo) return;
    const t = setInterval(() => setAgora(Date.now() + desvio.current), PASSO_MS);
    return () => clearInterval(t);
  }, [fixo]);
  return fixo ? Date.parse(fixo) : agora;
}

export function ProvedorPausa({ estado, enviar, agoraFixo, manualInicial = false, children }: ProvedorPausaProps) {
  const { somenteLeitura } = useModoSetor();
  const agoraMs = useRelogioDoServidor(estado?.atualizadoEm ?? null, agoraFixo);
  const [toqueLocal, setToqueLocal] = useState<number | null>(null);
  const [manual, setManual] = useState<number | null>(manualInicial ? 1 : null);
  const contadorManual = useRef(manualInicial ? 1 : 0);

  const avisarToque = useCallback((em: string) => {
    const t = Date.parse(em);
    setToqueLocal((atual) => (atual === null || t > atual ? t : atual));
  }, []);

  const situacao = useMemo(
    () => (estado ? pausaNoAparelho(estado, agoraMs, toqueLocal) : null),
    [estado, agoraMs, toqueLocal],
  );

  const parado = situacao?.tipo === "parado_sem_motivo" ? situacao : null;
  const pausado = situacao?.tipo === "pausado" ? situacao : null;
  const auto = !somenteLeitura && parado !== null;
  // O manual fecha sozinho se o setor pausou (outro aparelho) ou o dia fechou.
  const manualVale = manual !== null && !somenteLeitura && !pausado && situacao?.tipo !== "fechado";
  const desdeParado = parado?.desde ?? null;
  const aviso = useMemo(
    () =>
      auto && desdeParado
        ? { modo: "auto" as const, chave: `auto-${desdeParado}` }
        : manualVale
          ? { modo: "manual" as const, chave: `manual-${manual}` }
          : null,
    [auto, desdeParado, manualVale, manual],
  );

  const pilula: SituacaoSetor = !situacao
    ? (estado?.situacao ?? "sem_producao")
    : situacao.tipo === "rodando"
      ? "rodando"
      : situacao.tipo;

  const abrirPausa = useCallback(() => {
    contadorManual.current += 1;
    setManual(contadorManual.current);
  }, []);

  const retomar = useCallback(() => {
    if (!pausado?.id || somenteLeitura) return;
    enviar({ tipo: "pausa.encerrar", dados: { pausaId: pausado.id } });
  }, [enviar, pausado, somenteLeitura]);

  const registrar = useCallback(
    (e: Escolha) => {
      if (!aviso || !e.categoriaId) return;
      enviar({
        tipo: "pausa.iniciar",
        dados: {
          pausaId: novoId(),
          origem: aviso.modo === "auto" ? "aviso_respondido" : "operador",
          categoriaId: e.categoriaId,
          motivoId: e.motivoId,
          descricao: e.descricao.trim() || null,
          ...(aviso.modo === "auto" && parado ? { avisoEm: parado.avisoEm } : {}),
        },
      });
      setManual(null);
    },
    [aviso, enviar, parado],
  );

  const naoParou = useCallback(() => {
    if (!parado) return;
    enviar({
      tipo: "aviso.dispensar",
      dados: { avisoId: novoId(), avisoEm: parado.avisoEm, ultimoRegistroEm: estado?.atividade.ultimoRegistroEm ?? null },
    });
    setManual(null);
  }, [enviar, estado, parado]);

  const cancelar = useCallback(() => setManual(null), []);

  const valor: Pausa = {
    estado,
    somenteLeitura,
    agoraMs,
    situacao,
    pilula,
    categorias: estado?.config.pausas ?? [],
    aviso,
    abrirPausa,
    retomar,
    registrar,
    naoParou,
    cancelar,
  };

  return (
    <Contexto.Provider value={valor}>
      <ContextoAvisoDeToque.Provider value={avisarToque}>{children}</ContextoAvisoDeToque.Provider>
    </Contexto.Provider>
  );
}
