"use client";

import { useEffect, useState } from "react";

import { type CartaoSetorProps, type ParadaDoCartao, VistaSetores } from "@/components/vistas/VistaSetores";
import { useAoVivo } from "@/hooks/useAoVivo";
import type { ResumoAgora, ResumoSetor } from "@/lib/consultas/agora";

// "Escolha o setor" ao vivo (SCRUM-46 CA4, SCRUM-48 CA6): começa com o resumo lido no servidor e consulta
// /api/agora a cada 5 s. Os minutos da parada andam sozinhos: contam a partir de `desde` com a hora do
// servidor (`atualizadoEm`) corrigida pelo relógio do aparelho, sem depender do intervalo da consulta.

/** Minutos inteiros desde `desde`, na hora do servidor estimada agora. */
export function minutosDesde(desde: string, agoraServidorMs: number): number {
  return Math.max(0, Math.floor((agoraServidorMs - new Date(desde).getTime()) / 60_000));
}

export function cartaoDoResumo(s: ResumoSetor, agoraServidorMs: number): CartaoSetorProps {
  let parada: ParadaDoCartao | null = null;
  const p = s.parada;
  if (p?.tipo === "pausado") {
    parada = {
      tipo: "pausado",
      motivo: p.motivo ? `${p.categoria} › ${p.motivo}` : p.categoria,
      desde: p.desde,
      minutos: minutosDesde(p.desde, agoraServidorMs),
    };
  } else if (p?.tipo === "parado_sem_motivo") {
    parada = { tipo: "parado_sem_motivo", desde: p.desde, minutos: minutosDesde(p.desde, agoraServidorMs) };
  }
  return {
    setorId: s.setorId,
    nome: s.nome,
    valor: s.valor,
    meta: s.meta,
    pct: s.pct,
    faltam: s.faltam,
    acima: s.acima,
    ritmo: s.ritmo,
    previsao: s.previsao,
    parada,
  };
}

/** Os 3 setores com "—" quando a leitura falhou (os cartões continuam como links). */
const SEM_LEITURA: CartaoSetorProps[] = (["inj", "mon", "tes"] as const).map((setorId) => ({
  setorId,
  nome: { inj: "Injetora", mon: "Montagem", tes: "Teste & Embalagem" }[setorId],
  valor: null,
  meta: null,
  pct: null,
  faltam: null,
  acima: null,
  ritmo: null,
  previsao: "—",
  parada: null,
}));

export function SetoresAoVivo({ inicial }: { inicial: ResumoAgora | null }) {
  const { dados, erro, carregando } = useAoVivo<ResumoAgora>("/api/agora", 5_000, inicial);
  const resumo = dados ?? inicial;

  // Diferença entre o relógio do servidor e o do aparelho, medida a cada resposta.
  const [desvio, setDesvio] = useState(0);
  const [agora, setAgora] = useState(() => (resumo ? new Date(resumo.atualizadoEm).getTime() : 0));
  useEffect(() => {
    if (!resumo) return;
    const d = new Date(resumo.atualizadoEm).getTime() - Date.now();
    setDesvio(d);
    setAgora(Date.now() + d);
  }, [resumo]);
  // Os minutos andam sozinhos (a cada 15 s basta: a tela mostra minutos inteiros).
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now() + desvio), 15_000);
    return () => clearInterval(t);
  }, [desvio]);

  if (!resumo) {
    return <VistaSetores estado={carregando ? "carregando" : "erro"} setores={SEM_LEITURA} />;
  }
  return <VistaSetores estado={erro ? "erro" : "pronto"} setores={resumo.setores.map((s) => cartaoDoResumo(s, agora))} />;
}
