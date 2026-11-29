"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { VistaDesempenho } from "@/components/vistas/VistaDesempenho";
import { gravarParametros, useSobreposicaoNaUrl } from "@/hooks/useParametroUrl";
import { corrigirRegistro, marcarRevisado } from "@/lib/acoes/correcao-registro";
import { type Desempenho, lerChaveDoRegistro, type PeriodoDesempenho } from "@/lib/dominio/desempenho";
import { comParametros } from "@/lib/url/parametros";

import { type FiltrosDesempenho, lerFiltros, paraParametros } from "./filtros";
import type { EstadoDoRegistro } from "./Registro";

// Liga a vista do RH · Desempenho à URL (SCRUM-70). Medida, setor, operadora, origem, dia e aba trocam no lugar
// (`gravarParametros`, sem ir ao servidor: o resultado já vem quebrado); o período muda a consulta e navega
// (`router.replace`, sem entrada no histórico). Revalida ao voltar para a aba. Usa useSearchParams: fica atrás de
// um <Suspense> (cacheComponents).

export type DesempenhoNaUrlProps = {
  hoje: string;
  periodo: PeriodoDesempenho;
  dados: Desempenho | null;
  falhou: boolean;
};

export function DesempenhoNaUrl({ hoje, periodo, dados, falhou }: DesempenhoNaUrlProps) {
  const router = useRouter();
  const busca = useSearchParams();
  const filtros = useMemo(() => ({ ...lerFiltros(busca), periodo }), [busca, periodo]);
  // `?registro=inj-0911`: abrir entra no histórico (o voltar fecha), trocar de célula não empilha.
  const registro = useSobreposicaoNaUrl("registro");
  const aberto = lerChaveDoRegistro(registro.valor, dados?.dias ?? [], hoje);
  const setorAberto = aberto?.setor ?? null;
  const diaAberto = aberto?.dia ?? null;
  // O registro aberto vem da rota (sessão de RH ou Admin); `versao` relê depois de salvar.
  const [lido, setLido] = useState<{ chave: string; estado: EstadoDoRegistro } | null>(null);
  const [versao, setVersao] = useState(0);
  const chaveAtual = setorAberto && diaAberto ? `${setorAberto}:${diaAberto}:${versao}` : null;
  useEffect(() => {
    if (!setorAberto || !diaAberto || !chaveAtual) return;
    const controle = new AbortController();
    fetch(`/api/rh/registro?setor=${setorAberto}&dia=${diaAberto}`, { cache: "no-store", signal: controle.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => setLido({ chave: chaveAtual, estado: { estado: "pronto", registro: j.registro, podeCorrigir: Boolean(j.podeCorrigir) } }))
      .catch((erro: unknown) => {
        if ((erro as Error)?.name !== "AbortError") setLido({ chave: chaveAtual, estado: { estado: "erro" } });
      });
    return () => controle.abort();
  }, [setorAberto, diaAberto, chaveAtual]);
  const estadoRegistro: EstadoDoRegistro | null = chaveAtual
    ? lido?.chave === chaveAtual
      ? lido.estado
      : lido && lido.chave.startsWith(`${setorAberto}:${diaAberto}:`) && lido.estado.estado === "pronto"
        ? lido.estado
        : { estado: "carregando" }
    : null;

  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, [router]);

  const aoMudar = useCallback(
    (m: Partial<FiltrosDesempenho>) => {
      if (m.periodo !== undefined && m.periodo !== periodo) {
        // Outro período: outra consulta. O dia tocado e o registro aberto não valem mais.
        const nova = comParametros(window.location.search, { ...paraParametros(m), dia: null, registro: null });
        router.replace(`${window.location.pathname}${nova}`, { scroll: false });
        return;
      }
      const { periodo: _ignorado, ...resto } = m;
      void _ignorado;
      gravarParametros(paraParametros(resto));
    },
    [periodo, router],
  );

  return (
    <VistaDesempenho
      hoje={hoje}
      periodo={periodo}
      estado={falhou ? "erro" : "pronto"}
      dados={dados}
      filtros={filtros}
      aoMudar={aoMudar}
      aoTentarDeNovo={() => router.refresh()}
      registro={registro.valor}
      aoAbrirRegistro={(chave) => registro.abrir(chave)}
      aoFecharRegistro={registro.fechar}
      estadoRegistro={estadoRegistro}
      aoTentarRegistro={() => setVersao((v) => v + 1)}
      aoSalvarCorrecao={async (pedido) => {
        const r = await corrigirRegistro(pedido);
        if (!r.ok) return r;
        setVersao((v) => v + 1);
        router.refresh();
        return { ok: true };
      }}
      aoMarcarRevisado={async (setor, dia) => {
        const r = await marcarRevisado({ setorId: setor, dia });
        if (!r.ok) return r;
        setVersao((v) => v + 1);
        router.refresh();
        return { ok: true };
      }}
    />
  );
}
