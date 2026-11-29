"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { VistaPausas } from "@/components/vistas/VistaPausas";
import { useAoVivo } from "@/hooks/useAoVivo";
import { gravarParametros, useSobreposicaoNaUrl } from "@/hooks/useParametroUrl";
import type { ResumoAgora } from "@/lib/consultas/agora";
import { classificarPausa, salvarMotivosERegras } from "@/lib/acoes/pausas";
import type { DadosPausasRH } from "@/lib/consultas/pausas-rh";

import { type FiltrosPausas, lerMotivo, lerPeriodo, lerSetor } from "./contas";
import { PainelClassificar } from "./PainelClassificar";
import { PainelMotivos } from "./PainelMotivos";

// RH · Pausas ao vivo (SCRUM-77): os filtros na URL (`?periodo=&setor=&motivo=`, trocados no lugar, sem ir ao
// servidor: a leitura já traz o mês, ontem e hoje), "Setores agora" de /api/agora a cada 5 s e, quando a versão
// dos setores muda (pausa nova, parada encerrada, classificação ou regra salva noutro aparelho), `router.refresh()`
// traz as pausas e as regras de novo. Painéis por parâmetro (`?classificar=<id>`, `?motivos=1`), com entrada no
// histórico (o voltar fecha). Usa useSearchParams: fica dentro do <Suspense> da página.

export function PausasAoVivo({ inicial }: { inicial: DadosPausasRH | null }) {
  const router = useRouter();
  const [, iniciar] = useTransition();
  const busca = useSearchParams();
  const { dados: resumo } = useAoVivo<ResumoAgora>("/api/agora", 5_000, inicial?.resumo ?? null);

  const versao = useRef<string | null>(inicial?.resumo.versao ?? null);
  useEffect(() => {
    if (!resumo) return;
    if (versao.current !== null && versao.current !== resumo.versao) iniciar(() => router.refresh());
    versao.current = resumo.versao;
  }, [resumo, router]);

  const filtros: FiltrosPausas = {
    periodo: lerPeriodo(busca.get("periodo")),
    setor: lerSetor(busca.get("setor")),
    motivo: lerMotivo(busca.get("motivo"), inicial?.config.categorias ?? []),
  };

  const aoMudarFiltros = useCallback((f: Partial<FiltrosPausas>) => {
    const mudancas: Record<string, string | null> = {};
    if ("periodo" in f) mudancas.periodo = f.periodo && f.periodo !== "hoje" ? f.periodo : null;
    if ("setor" in f) mudancas.setor = f.setor ?? null;
    if ("motivo" in f) mudancas.motivo = f.motivo ?? null;
    gravarParametros(mudancas);
  }, []);

  const classificar = useSobreposicaoNaUrl("classificar");
  const motivos = useSobreposicaoNaUrl("motivos", "1");
  const { abrir: abrirClassificar } = classificar;
  const { abrir: abrirMotivos } = motivos;
  const aoClassificar = useCallback((id: string) => abrirClassificar(id), [abrirClassificar]);
  const aoAbrirMotivos = useCallback(() => abrirMotivos(), [abrirMotivos]);

  // "Regras salvas": some sozinho depois de 5 s.
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 5_000);
    return () => clearTimeout(t);
  }, [aviso]);

  return (
    <VistaPausas
      dados={inicial}
      resumo={resumo}
      falhou={inicial === null}
      filtros={filtros}
      aoMudarFiltros={aoMudarFiltros}
      aoClassificar={aoClassificar}
      aoAbrirMotivos={aoAbrirMotivos}
      aviso={aviso}
    >
      {inicial && (
        <PainelClassificar
          dados={inicial}
          pausaId={classificar.aberta ? classificar.valor : null}
          aoFechar={classificar.fechar}
          aoSalvar={classificarPausa}
        />
      )}
      {inicial && (
        <PainelMotivos
          dados={inicial}
          aberto={motivos.aberta}
          aoFechar={motivos.fechar}
          aoSalvar={salvarMotivosERegras}
          aoSalvo={setAviso}
        />
      )}
    </VistaPausas>
  );
}
