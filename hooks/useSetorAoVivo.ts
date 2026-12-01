"use client";

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { ContextoAvisoDeToque } from "@/components/pausa/contexto";

import type { EstadoDoSetor } from "@/lib/consultas/setor";
import type { SetorId } from "@/lib/dominio/tablets";
import { aplicarPendentes, type Pendente, pendentesRestantes } from "@/lib/tablet/otimista";
import type { ItemFila, MotivoRejeicao, RespostaSync } from "@/lib/validacao/sync";

import { useAoVivo } from "./useAoVivo";

// Estado do setor ao vivo com escrita otimista (SCRUM-49, 54, 56). Lê `/api/tablet/estado` no intervalo da
// tela (Injetora e Teste 15 s, Montagem e Mesas 2 s) e manda cada toque pelo `POST /api/tablet/sync`
// (SCRUM-38), um envio por vez, na ordem. O número sobe na hora: a operação fica aplicada por cima do
// estado lido até a leitura seguinte trazê-la. Rejeitada, ela sai e a tela avisa.
// Sem rede o item fica na memória e é reenviado (a fila que sobrevive a recarga é o SCRUM-86).

/** O item como a tela monta: id, seq, setor e hora entram aqui. */
export type NovoItem =
  | { tipo: "registro"; dados: Extract<ItemFila, { tipo: "registro" }>["dados"]; placas?: number }
  | { tipo: "registro.desfazer"; dados: Extract<ItemFila, { tipo: "registro.desfazer" }>["dados"] }
  | { tipo: "lote.fechar"; dados: Extract<ItemFila, { tipo: "lote.fechar" }>["dados"] }
  | { tipo: "lote.medida"; dados: Extract<ItemFila, { tipo: "lote.medida" }>["dados"] }
  | { tipo: "lote.reabrir"; dados: Extract<ItemFila, { tipo: "lote.reabrir" }>["dados"] }
  | { tipo: "jornada.fechar"; dados: Extract<ItemFila, { tipo: "jornada.fechar" }>["dados"] }
  | { tipo: "jornada.reabrir"; dados: Extract<ItemFila, { tipo: "jornada.reabrir" }>["dados"] }
  | { tipo: "pausa.iniciar"; dados: Extract<ItemFila, { tipo: "pausa.iniciar" }>["dados"] }
  | { tipo: "pausa.encerrar"; dados: Extract<ItemFila, { tipo: "pausa.encerrar" }>["dados"] }
  | { tipo: "aviso.dispensar"; dados: Extract<ItemFila, { tipo: "aviso.dispensar" }>["dados"] };

export type Rejeicao = { motivo: MotivoRejeicao; tipo: ItemFila["tipo"]; em: number };

const REENVIO_MS = 5_000;
let ultimaSeq = 0;

/** Ordem local crescente, mesmo com dois toques no mesmo milissegundo. */
function proximaSeq(): number {
  ultimaSeq = Math.max(ultimaSeq + 1, Date.now() * 1000);
  return ultimaSeq;
}

/** Alguma mesa do setor tem botão ESP32 ativo. */
export function temBotaoEmMesa(estado: Pick<EstadoDoSetor, "mesas">): boolean {
  return Boolean(estado.mesas?.some((m) => m.temBotao));
}

export function novoId(): string {
  return crypto.randomUUID();
}

export type SetorAoVivo = {
  /** Estado lido com as operações pendentes aplicadas por cima; `null` até a primeira leitura. */
  estado: EstadoDoSetor | null;
  /** O estado como o servidor mandou (sem as pendentes). */
  lido: EstadoDoSetor | null;
  erro: boolean;
  carregando: boolean;
  /** Enfileira e envia. Devolve o item completo (com o id). */
  enviar: (novo: NovoItem) => ItemFila;
  /** Última recusa do servidor (some sozinha depois de alguns segundos). */
  rejeicao: Rejeicao | null;
  /** Operações ainda não confirmadas (sem rede, ou esperando a resposta). */
  aguardando: number;
  recarregar: () => void;
};

export function useSetorAoVivo(
  setor: SetorId,
  intervaloMs: number,
  { inicial, somenteLeitura }: { inicial?: EstadoDoSetor | null; somenteLeitura?: boolean } = {},
): SetorAoVivo {
  // RH/Admin leem o setor da tela; o tablet lê o dele (o servidor confere).
  const url = somenteLeitura ? `/api/tablet/estado?setor=${setor}` : "/api/tablet/estado";
  // Com botão ESP32 numa mesa, quem muda o número está fora do tablet: não recua para 30 s (SCRUM-88).
  const vivo = useAoVivo<EstadoDoSetor>(url, intervaloMs, inicial, { manterIntervalo: temBotaoEmMesa });
  const [pendentes, setPendentes] = useState<Pendente[]>([]);
  const [rejeicao, setRejeicao] = useState<Rejeicao | null>(null);
  const fila = useRef<Pendente[]>([]);
  const enviando = useRef(false);
  const reenvio = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const recarregar = vivo.recarregar;
  // A barra da pausa (outro leitor do mesmo setor) fica sabendo de cada +1 na hora: a faixa some (SCRUM-61 CA4).
  const avisarToque = useContext(ContextoAvisoDeToque);

  // A leitura nova já traz o que foi aplicado: deixa de contar por cima (derivado no render) e sai da lista
  // na próxima mudança da lista (a ref guarda a última leitura para isso).
  const ultimaLeitura = useRef<EstadoDoSetor | null>(null);
  useEffect(() => {
    ultimaLeitura.current = vivo.dados;
  }, [vivo.dados]);
  const vigentes = useMemo(() => pendentesRestantes(vivo.dados, pendentes), [vivo.dados, pendentes]);

  useEffect(() => {
    if (!rejeicao) return;
    const t = setTimeout(() => setRejeicao(null), 6_000);
    return () => clearTimeout(t);
  }, [rejeicao]);

  useEffect(() => () => clearTimeout(reenvio.current), []);

  const despacharRef = useRef<() => Promise<void>>(async () => {});
  const despachar = useCallback(async () => {
    if (enviando.current) return;
    const lote = fila.current.filter((p) => p.versaoAplicada === null);
    if (lote.length === 0) return;
    enviando.current = true;
    try {
      const resposta = await fetch("/api/tablet/sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enviadoEm: new Date().toISOString(), itens: lote.map((p) => p.item) }),
      });
      if (!resposta.ok && resposta.status !== 401) throw new Error(`HTTP ${resposta.status}`);
      const corpo = (await resposta.json()) as RespostaSync & { erro?: string };
      const porId = new Map((corpo.resultados ?? []).map((r) => [r.id, r]));
      const recusados = new Set<string>();
      for (const p of lote) {
        const r = porId.get(p.item.id);
        if (!r) continue;
        if (r.resultado === "aplicada") p.versaoAplicada = corpo.versao;
        else {
          recusados.add(p.item.id);
          setRejeicao({ motivo: r.motivo, tipo: p.item.tipo, em: Date.now() });
        }
      }
      fila.current = fila.current.filter((p) => !recusados.has(p.item.id) && p.versaoAplicada === null);
      setPendentes((atual) =>
        atual
          .filter((p) => !recusados.has(p.item.id))
          .map((p) => {
            const r = porId.get(p.item.id);
            return r?.resultado === "aplicada" ? { ...p, versaoAplicada: corpo.versao } : p;
          }),
      );
      recarregar();
    } catch {
      // Sem rede: tenta de novo daqui a pouco, na mesma ordem.
      clearTimeout(reenvio.current);
      reenvio.current = setTimeout(() => void despacharRef.current(), REENVIO_MS);
    } finally {
      enviando.current = false;
    }
    if (fila.current.some((p) => p.versaoAplicada === null)) void despacharRef.current();
  }, [recarregar]);
  useEffect(() => {
    despacharRef.current = despachar;
  }, [despachar]);

  const enviar = useCallback(
    (novo: NovoItem): ItemFila => {
      const item = {
        id: novoId(),
        seq: proximaSeq(),
        setor,
        ocorridoEm: new Date().toISOString(),
        tipo: novo.tipo,
        dados: novo.dados,
      } as ItemFila;
      const pendente: Pendente = {
        item,
        versaoAplicada: null,
        placas: novo.tipo === "registro" ? novo.placas : undefined,
      };
      fila.current.push(pendente);
      setPendentes((p) => [...pendentesRestantes(ultimaLeitura.current, p), pendente]);
      void despachar();
      if (novo.tipo === "registro" && novo.dados.natureza === "toque") avisarToque?.(item.ocorridoEm);
      return item;
    },
    [setor, despachar, avisarToque],
  );

  const estado = useMemo(
    () => (vivo.dados ? aplicarPendentes(vivo.dados, vigentes) : null),
    [vivo.dados, vigentes],
  );

  return {
    estado,
    lido: vivo.dados,
    erro: vivo.erro,
    carregando: vivo.carregando,
    enviar,
    rejeicao,
    aguardando: vigentes.filter((p) => p.versaoAplicada === null).length,
    recarregar,
  };
}

/** Texto curto da recusa, para a caixa "Último registro". */
export function textoDaRejeicao(r: Rejeicao): string {
  switch (r.motivo) {
    case "sem_saldo":
      return "Não registrado: não há saldo para tirar";
    case "lote_fechado":
      return r.tipo === "lote.reabrir"
        ? "Não reabriu: o lote novo já tem registros"
        : "Não registrado: o lote mudou em outro aparelho";
    case "mesa_sem_configuracao":
      return "Não registrado: a mesa está sem operadora ou tamanho";
    case "ja_desfeito":
      return "Esse registro já foi desfeito";
    case "falta_confirmar_zero":
      return "Confirme o fechamento com total zero";
    case "tablet_revogado":
      return "Este tablet foi desvinculado";
    case "ja_pausado":
      return "O setor já foi pausado em outro aparelho";
    default:
      return "Não registrado: o servidor recusou";
  }
}
