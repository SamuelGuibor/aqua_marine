import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { PedidosAoVivo } from "@/components/rh/pedidos/PedidosAoVivo";
import { VistaPedidos } from "@/components/vistas/VistaPedidos";
import { paginaExigeRH } from "@/lib/auth/acesso";
import { type PedidosEEstoque, pedidosEEstoque } from "@/lib/consultas/pedidos";
import { diaDe } from "@/lib/dominio/tempo";

// /rh/pedidos · Pedidos e estoque (SCRUM-74, 75, 76). Shell estático: a barra (layout), o título e os esqueletos.
// Atrás do <Suspense>: a sessão (de novo, antes de ler) e a consulta `pedidosEEstoque` (em cache, tags `estoque` e
// `op`), que depois se atualiza sozinha a cada 30 s. Filtro (`?medida=`) e OP aberta (`?op=`) são lidos no aparelho.

export const metadata: Metadata = {
  title: "Pedidos e estoque · RH · AquaPulse",
};

export default function PaginaPedidos() {
  return (
    <Suspense fallback={<VistaPedidos dados={null} falhou={false} filtro={null} op={null} />}>
      <Pedidos />
    </Suspense>
  );
}

async function lerPedidos(): Promise<PedidosEEstoque | null> {
  try {
    return await pedidosEEstoque(diaDe(new Date()));
  } catch (erro) {
    unstable_rethrow(erro);
    console.error("RH · Pedidos: falha ao ler o estoque", erro);
    return null;
  }
}

async function Pedidos() {
  await paginaExigeRH();
  return <PedidosAoVivo inicial={await lerPedidos()} />;
}
