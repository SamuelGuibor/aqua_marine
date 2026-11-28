"use client";

import { useAoVivo } from "@/hooks/useAoVivo";
import type { SituacaoSetor } from "@/lib/consultas/agora";

import { CabecalhoOperador, type CabecalhoOperadorProps } from "./CabecalhoOperador";

// A barra com a pílula atualizando sozinha (SCRUM-45 CA5), pelo hook do SCRUM-39:
// - tablet do setor: /api/tablet/estado a cada 15 s (o intervalo da Injetora e do Teste);
// - só leitura (sessão de RH/Admin ou TV): /api/agora a cada 5 s, que aceita sessão.
// Começa com a situação lida no servidor; se a consulta falhar, mantém a última.

type Estado = { situacao?: SituacaoSetor };
type Agora = { setores?: { setorId: string; situacao: SituacaoSetor }[] };

export type CabecalhoOperadorAoVivoProps = Omit<CabecalhoOperadorProps, "situacao"> & {
  situacaoInicial: SituacaoSetor;
};

export function CabecalhoOperadorAoVivo({ situacaoInicial, ...barra }: CabecalhoOperadorAoVivoProps) {
  const leitura = Boolean(barra.somenteLeitura);
  const { dados } = useAoVivo<Estado & Agora>(
    leitura ? "/api/agora" : "/api/tablet/estado",
    leitura ? 5_000 : 15_000,
  );
  const lida = leitura ? dados?.setores?.find((s) => s.setorId === barra.setor)?.situacao : dados?.situacao;
  return <CabecalhoOperador {...barra} situacao={lida ?? situacaoInicial} />;
}
