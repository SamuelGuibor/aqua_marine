"use client";

import { useAoVivo } from "@/hooks/useAoVivo";

import { ListaProducao } from "./ListaProducao";
import type { ResumoDaArea } from "./producao";

// Produção de hoje da Área que se atualiza sozinha (SCRUM-40 CA4): começa com o resumo lido no
// servidor e consulta /api/agora a cada 5 s (o hook pausa com a aba escondida). Se a consulta
// falhar, mantém os últimos números e avisa "Não foi possível atualizar".

export function ProducaoAoVivo({ inicial }: { inicial: ResumoDaArea | null }) {
  const { dados, erro } = useAoVivo<ResumoDaArea>("/api/agora", 5_000);
  const resumo = dados ?? inicial;
  return <ListaProducao resumo={resumo} falhou={resumo === null || erro} />;
}
