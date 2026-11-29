"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

import { VistaPedidos } from "@/components/vistas/VistaPedidos";
import { useAoVivo } from "@/hooks/useAoVivo";
import { gravarParametros, useSobreposicaoNaUrl } from "@/hooks/useParametroUrl";
import {
  ajustarEstoque,
  cancelarOP,
  criarOP,
  definirMinimos,
  editarOP,
  registrarExpedicao,
} from "@/lib/acoes/pedidos";
import type { PedidosEEstoque } from "@/lib/consultas/pedidos";

import type { AcoesPedidos } from "./acoes";
import { type FiltroMedida, lerFiltro } from "./contas";

// RH · Pedidos e estoque ao vivo (SCRUM-74): começa com o que o servidor leu e consulta /api/rh/pedidos a cada 30 s
// com a aba visível (`useAoVivo`); depois de cada escrita consulta na hora. A medida (`?medida=3`) troca no lugar;
// a OP aberta (`?op=OP-00015`) entra no histórico, para o voltar fechar. Usa useSearchParams: fica no <Suspense>.

const ACOES: AcoesPedidos = { criarOP, editarOP, cancelarOP, registrarExpedicao, ajustarEstoque, definirMinimos };

export function PedidosAoVivo({ inicial }: { inicial: PedidosEEstoque | null }) {
  const { dados, erro, recarregar } = useAoVivo<PedidosEEstoque>("/api/rh/pedidos", 30_000, inicial);
  const atual = dados ?? inicial;
  const busca = useSearchParams();
  const filtro = lerFiltro(busca.get("medida"), atual?.medidas ?? []);
  const op = useSobreposicaoNaUrl("op");

  const aoMudarFiltro = useCallback((m: FiltroMedida) => gravarParametros({ medida: m === null ? null : String(m) }), []);
  const { abrir, fechar } = op;

  return (
    <VistaPedidos
      dados={atual}
      falhou={erro}
      filtro={filtro}
      aoMudarFiltro={aoMudarFiltro}
      op={op.valor}
      aoAbrirOP={abrir}
      aoFecharOP={fechar}
      acoes={ACOES}
      aoSalvar={recarregar}
    />
  );
}
