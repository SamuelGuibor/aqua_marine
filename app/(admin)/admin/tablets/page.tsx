import type { Metadata } from "next";
import { Suspense } from "react";

import { EsqueletoAdmin } from "@/components/admin/EsqueletoAdmin";
import { qrsDosTablets } from "@/components/admin/qr";
import { ConteudoAdminTablets, type TabletAdmin, TopoAdminTablets } from "@/components/vistas/VistaAdminTablets";
import { criarTablet, desvincularTablet, editarTablet, gerarNovoCodigo } from "@/lib/acoes/tablets";
import { paginaExigeAdmin } from "@/lib/auth/acesso";
import { adminTablets } from "@/lib/consultas/tablets";

// Admin › Tablets (SCRUM-41). Shell estático: barra (layout) e título. Atrás do <Suspense>: a sessão
// de admin, a lista (em cache com a tag config:tablets) e o QR de cada tablet, gerado aqui no servidor.
// O tablet selecionado e o formulário ficam na URL (?tablet=<id>, ?novo=1, ?editar=1), lidos no cliente.

export const metadata: Metadata = { title: "Tablets · Admin · AquaPulse" };

export default function PaginaAdminTablets() {
  return (
    <>
      <TopoAdminTablets />
      <Suspense fallback={<EsqueletoAdmin rotulo="Carregando os tablets" />}>
        <ListaEPainel />
      </Suspense>
    </>
  );
}

async function ListaEPainel() {
  await paginaExigeAdmin();
  const tablets: TabletAdmin[] = (await adminTablets()).map((t) => ({
    id: t.id,
    nome: t.nome,
    setorId: t.setorId,
    codigo: t.codigo,
    vinculado: t.situacao === "Vinculado",
  }));
  return (
    <ConteudoAdminTablets
      tablets={tablets}
      qrs={await qrsDosTablets(tablets)}
      acoes={{ criar: criarTablet, editar: editarTablet, gerarNovoCodigo, desvincular: desvincularTablet }}
    />
  );
}
