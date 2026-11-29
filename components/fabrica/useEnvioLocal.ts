"use client";

import { useCallback, useMemo, useState } from "react";

import { type NovoItem, novoId } from "@/hooks/useSetorAoVivo";
import type { EstadoDoSetor } from "@/lib/consultas/setor";
import { aplicarPendentes, type Pendente } from "@/lib/tablet/otimista";
import type { ItemFila } from "@/lib/validacao/sync";

// Galeria das telas de operador: o `enviar` aplica cada operação por cima do estado de exemplo com as mesmas
// contas do estado otimista do tablet (lib/tablet/otimista), sem rede. Serve para a tela ficar interativa.

export function useEnvioLocal(
  base: EstadoDoSetor,
  agoraFixo?: string,
): { estado: EstadoDoSetor; enviar: (novo: NovoItem) => ItemFila } {
  const [pendentes, setPendentes] = useState<Pendente[]>([]);
  const enviar = useCallback(
    (novo: NovoItem): ItemFila => {
      const item = {
        id: novoId(),
        seq: Date.now(),
        setor: base.setorId,
        ocorridoEm: agoraFixo ?? new Date().toISOString(),
        tipo: novo.tipo,
        dados: novo.dados,
      } as ItemFila;
      setPendentes((p) => [...p, { item, versaoAplicada: null }]);
      return item;
    },
    [base.setorId, agoraFixo],
  );
  const estado = useMemo(() => aplicarPendentes(base, pendentes), [base, pendentes]);
  return { estado, enviar };
}
