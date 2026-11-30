"use client";

// Atualização automática das telas (SCRUM-39): um só hook para todas.
// - Consulta `url` a cada `intervaloMs` (Montagem e Mesas 2 s; Área, Fábrica, RH · Agora 5 s; Injetora e Teste 15 s).
// - Manda `?v=` com a última `versao` recebida; `{ mudou: false }` mantém os dados.
// - Com a aba escondida não faz nenhuma chamada; ao voltar a ficar visível consulta na hora.
// - Depois de 5 min sem mudança recua para 30 s; volta ao intervalo da tela na primeira mudança. A tela pode
//   pedir para não recuar (`manterIntervalo`: a Montagem com botão ESP32 mostra o pulso em até 2 s, SCRUM-88).
// Sem dependência nova: `fetch` + `setTimeout` encadeado (nunca duas chamadas ao mesmo tempo).
import { useCallback, useEffect, useRef, useState } from "react";

export const RECUO_MS = 30_000;
export const SEM_MUDANCA_ATE_RECUAR_MS = 5 * 60_000;

export type AoVivo<T> = { dados: T | null; erro: boolean; carregando: boolean };
export type AoVivoComRecarga<T> = AoVivo<T> & {
  /** Consulta na hora (depois de uma escrita), sem esperar o intervalo. */
  recarregar: () => void;
  /**
   * Hora (ISO, relógio do aparelho) da última consulta que deu certo, com ou sem mudança. Só com
   * `{ marcarLeitura: true }` (RH · Agora, "atualizado 09:49:57"); sem a opção fica `null`.
   */
  ultimaLeituraEm: string | null;
};

export type OpcoesAoVivo<T = unknown> = {
  /** Guarda a hora de cada consulta que deu certo (redesenha a cada consulta). */
  marcarLeitura?: boolean;
  /** Com os últimos dados lidos: `true` = continua no intervalo da tela, sem recuar para 30 s. */
  manterIntervalo?: (dados: T) => boolean;
};

/** `url` com `v=<versao>` (sem versão, a própria `url`). */
export function urlComVersao(url: string, versao: string | null): string {
  if (versao === null) return url;
  return `${url}${url.includes("?") ? "&" : "?"}v=${encodeURIComponent(versao)}`;
}

/** Intervalo até a próxima consulta: o da tela, ou 30 s depois de 5 min sem mudança (se a tela deixa recuar). */
export function proximoIntervalo(intervaloMs: number, semMudancaHaMs: number, manter = false): number {
  return !manter && semMudancaHaMs >= SEM_MUDANCA_ATE_RECUAR_MS ? Math.max(intervaloMs, RECUO_MS) : intervaloMs;
}

/** A `versao` de uma resposta (texto ou número), ou `null`. */
export function versaoDe(dados: unknown): string | null {
  if (dados && typeof dados === "object" && "versao" in dados) {
    const v = (dados as { versao: unknown }).versao;
    if (typeof v === "string" || typeof v === "number") return String(v);
  }
  return null;
}

/** Resposta do servidor: `{ mudou: false }` ou os dados novos (com ou sem `mudou: true`). */
export function lerResposta<T>(corpo: unknown): { mudou: false } | { mudou: true; dados: T } {
  if (corpo && typeof corpo === "object" && (corpo as { mudou?: unknown }).mudou === false) {
    return { mudou: false };
  }
  const dados = { ...(corpo as Record<string, unknown>) };
  delete dados.mudou;
  return { mudou: true, dados: dados as T };
}

const escondida = () => document.visibilityState === "hidden";

/**
 * `inicial`: dados já lidos pelo servidor na renderização da página (sem esqueleto na primeira pintura).
 * A primeira consulta sai na hora mesmo assim (sem `?v=`), para não depender da idade da página.
 */
export function useAoVivo<T>(
  url: string,
  intervaloMs: number,
  inicial?: T | null,
  { marcarLeitura = false, manterIntervalo }: OpcoesAoVivo<T> = {},
): AoVivoComRecarga<T> {
  // Em ref: a função muda a cada desenho e não deve reiniciar o relógio das consultas.
  const manter = useRef(manterIntervalo);
  useEffect(() => {
    manter.current = manterIntervalo;
  });
  const dadosIniciais = useRef(inicial ?? null);
  const [estado, setEstado] = useState<AoVivo<T> & { url: string; lidoEm: string | null }>(() => ({
    url,
    dados: inicial ?? null,
    erro: false,
    carregando: inicial == null,
    lidoEm: null,
  }));
  const consultarAgora = useRef<() => void>(() => {});
  const recarregar = useCallback(() => consultarAgora.current(), []);

  useEffect(() => {
    let vivo = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let emCurso: AbortController | undefined;
    let versao: string | null = null;
    let ultimaMudanca = Date.now();
    let ultimos: T | null = dadosIniciais.current;

    function agendar() {
      if (!vivo || timer !== undefined || emCurso || escondida()) return;
      const segurar = ultimos !== null && Boolean(manter.current?.(ultimos));
      timer = setTimeout(consultar, proximoIntervalo(intervaloMs, Date.now() - ultimaMudanca, segurar));
    }

    async function consultar() {
      timer = undefined;
      if (!vivo || emCurso || escondida()) return;
      const controle = new AbortController();
      emCurso = controle;
      try {
        const resposta = await fetch(urlComVersao(url, versao), {
          cache: "no-store",
          credentials: "same-origin",
          signal: controle.signal,
        });
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
        const lida = lerResposta<T>(await resposta.json());
        if (!vivo) return;
        const lidoEm = marcarLeitura ? new Date().toISOString() : null;
        if (lida.mudou) {
          versao = versaoDe(lida.dados);
          ultimaMudanca = Date.now();
          ultimos = lida.dados;
          setEstado({ url, dados: lida.dados, erro: false, carregando: false, lidoEm });
        } else {
          setEstado((e) =>
            e.erro || e.carregando || lidoEm ? { ...e, erro: false, carregando: false, lidoEm: lidoEm ?? e.lidoEm } : e,
          );
        }
      } catch {
        // Cancelada (aba escondida ou tela saiu): não é erro. Senão, mantém os últimos dados.
        if (vivo && !controle.signal.aborted) {
          setEstado((e) =>
            e.url === url
              ? { ...e, erro: true, carregando: false }
              : { url, dados: null, erro: true, carregando: false, lidoEm: null },
          );
        }
      } finally {
        if (emCurso === controle) emCurso = undefined;
      }
      agendar();
    }

    function aoMudarVisibilidade() {
      if (escondida()) {
        clearTimeout(timer);
        timer = undefined;
        emCurso?.abort();
      } else {
        void consultar();
      }
    }

    consultarAgora.current = () => {
      if (!vivo) return;
      // Uma consulta em curso pode ser anterior à escrita: cancela e consulta de novo.
      emCurso?.abort();
      emCurso = undefined;
      clearTimeout(timer);
      timer = undefined;
      void consultar();
    };

    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    void consultar();
    return () => {
      vivo = false;
      clearTimeout(timer);
      emCurso?.abort();
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
    };
  }, [url, intervaloMs, marcarLeitura]);

  // Trocou de URL: até a primeira resposta dela, nada dos dados da anterior.
  if (estado.url !== url) return { dados: null, erro: false, carregando: true, recarregar, ultimaLeituraEm: null };
  return {
    dados: estado.dados,
    erro: estado.erro,
    carregando: estado.carregando,
    recarregar,
    ultimaLeituraEm: estado.lidoEm,
  };
}
