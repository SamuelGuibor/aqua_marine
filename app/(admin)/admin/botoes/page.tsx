import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminBotoesAoVivo } from "@/components/admin/AdminBotoesAoVivo";
import { painelDeBotoes } from "@/components/admin/botoes-tela";
import { EsqueletoAdmin } from "@/components/admin/EsqueletoAdmin";
import { TopoAdminBotoes } from "@/components/vistas/VistaAdminBotoes";
import { criarBotao, desativarBotao, editarBotao, gerarNovoToken, reativarBotao } from "@/lib/acoes/botoes";
import { paginaExigeAdmin } from "@/lib/auth/acesso";
import { dadosDosBotoes } from "@/lib/consultas/botoes";
import { dbLeitura } from "@/lib/db/cliente";

// Admin › Botões ESP32 (SCRUM-89). Shell estático: barra (layout) e título. Atrás do <Suspense>: a sessão de
// admin e a primeira leitura, sem cache; depois a tela se atualiza por GET /api/admin/botoes. O botão
// selecionado e o formulário ficam na URL (?botao=<id>, ?novo=1, ?editar=1), lidos no cliente.

export const metadata: Metadata = { title: "Botões ESP32 · Admin · AquaPulse" };

export default function PaginaAdminBotoes() {
  return (
    <>
      <TopoAdminBotoes />
      <Suspense fallback={<EsqueletoAdmin rotulo="Carregando os botões" />}>
        <ListaEPainel />
      </Suspense>
    </>
  );
}

async function ListaEPainel() {
  await paginaExigeAdmin();
  const dados = await dadosDosBotoes(dbLeitura());
  return (
    <AdminBotoesAoVivo
      inicial={painelDeBotoes(dados, new Date())}
      acoes={{
        criar: criarBotao,
        editar: editarBotao,
        gerarNovoToken,
        desativar: desativarBotao,
        reativar: reativarBotao,
      }}
    />
  );
}
