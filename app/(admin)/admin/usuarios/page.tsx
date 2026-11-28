import type { Metadata } from "next";
import { Suspense } from "react";

import { EsqueletoAdmin } from "@/components/admin/EsqueletoAdmin";
import { quandoCurto } from "@/components/admin/formatos";
import { ConteudoAdminUsuarios, TopoAdminUsuarios } from "@/components/vistas/VistaAdminUsuarios";
import { criarUsuario, desativarUsuario, redefinirSenha } from "@/lib/acoes/usuarios";
import { paginaExigeAdmin } from "@/lib/auth/acesso";
import { adminUsuarios } from "@/lib/consultas/usuarios";

// Admin › Usuários (SCRUM-43). Shell estático: barra (layout) e título. Atrás do <Suspense>: a sessão
// de admin e a lista (sem cache: o último acesso muda a cada entrada). Nunca lê nem mostra senha.
// O usuário selecionado e o formulário ficam na URL (?usuario=<id>, ?novo=1), lidos no cliente.

export const metadata: Metadata = { title: "Usuários · Admin · AquaPulse" };

export default function PaginaAdminUsuarios() {
  return (
    <>
      <TopoAdminUsuarios />
      <Suspense fallback={<EsqueletoAdmin rotulo="Carregando os usuários" />}>
        <ListaEPainel />
      </Suspense>
    </>
  );
}

async function ListaEPainel() {
  const sessao = await paginaExigeAdmin();
  const agora = new Date();
  const usuarios = (await adminUsuarios()).map((u) => ({
    id: u.id,
    nome: u.nome,
    papel: u.papel,
    ultimoAcesso: u.ultimoAcessoEm ? quandoCurto(u.ultimoAcessoEm, agora) : "Nunca entrou",
    ativo: u.ativo,
    voce: u.id === sessao.usuarioId,
  }));
  return (
    <ConteudoAdminUsuarios
      usuarios={usuarios}
      acoes={{ criar: criarUsuario, redefinirSenha, desativar: desativarUsuario }}
    />
  );
}
