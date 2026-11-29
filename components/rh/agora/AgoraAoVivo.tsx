"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

import { VistaAgora } from "@/components/vistas/VistaAgora";
import { useAoVivo } from "@/hooks/useAoVivo";
import { gravarParametros, useSobreposicaoNaUrl } from "@/hooks/useParametroUrl";
import type { AgoraRH } from "@/lib/consultas/agora-rh";
import type { SetorId } from "@/lib/dominio/tablets";

import { type FiltroMedida, lerFiltroMedida } from "./contas";

// RH · Agora ao vivo (SCRUM-67 CA3, SCRUM-68 CA7): começa com o que o servidor leu e consulta
// /api/agora?detalhe=rh a cada 5 s com a aba visível (recua para 30 s depois de 5 min sem mudança). A medida
// (`?medida=2`) troca no lugar; o setor em foco (`?setor=mon`) abre com entrada no histórico, para o voltar
// do celular fechar a tela cheia. Usa useSearchParams: fica dentro do <Suspense> da página.

const SETORES: readonly SetorId[] = ["inj", "mon", "tes"];
const lerSetor = (v: string | null): SetorId | null => (SETORES as readonly string[]).includes(v ?? "") ? (v as SetorId) : null;

export function AgoraAoVivo({ inicial }: { inicial: AgoraRH | null }) {
  const { dados, erro, ultimaLeituraEm } = useAoVivo<AgoraRH>("/api/agora?detalhe=rh", 5_000, inicial, {
    marcarLeitura: true,
  });
  const atual = dados ?? inicial;
  const busca = useSearchParams();
  const medida = lerFiltroMedida(busca.get("medida"), atual?.detalhe ?? null);
  const foco = useSobreposicaoNaUrl("setor");

  const aoMudarMedida = useCallback(
    (m: FiltroMedida) => gravarParametros({ medida: m === null ? null : String(m) }),
    [],
  );
  const { abrir, fechar } = foco;
  const aoMudarSetor = useCallback((s: SetorId | null) => (s ? abrir(s) : fechar()), [abrir, fechar]);

  return (
    <VistaAgora
      dados={atual}
      falhou={erro}
      lidoEm={ultimaLeituraEm ?? inicial?.atualizadoEm ?? null}
      medida={medida}
      aoMudarMedida={aoMudarMedida}
      setor={lerSetor(foco.valor)}
      aoMudarSetor={aoMudarSetor}
    />
  );
}
