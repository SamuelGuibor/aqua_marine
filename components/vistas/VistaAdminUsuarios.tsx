import { AdminUsuarios, type AdminUsuariosProps } from "@/components/admin/AdminUsuarios";
import { BotaoAbrirNovo } from "@/components/admin/BotaoAbrirNovo";
import { TopoAdmin } from "@/components/admin/CascaAdmin";

// Admin › Usuários (SCRUM-43). Sem quadro no protótipo: repete a casca e as medidas de Admin › Tablets
// (lista à esquerda, painel de detalhe ou formulário à direita). Vista pura: tudo chega por props.

export type {
  AcoesAdminUsuarios,
  AdminUsuariosProps,
  InicialAdminUsuarios,
  PapelUsuario,
  UsuarioAdmin,
} from "@/components/admin/AdminUsuarios";

export type VistaAdminUsuariosProps = AdminUsuariosProps;

export function TopoAdminUsuarios() {
  return (
    <TopoAdmin
      titulo="Usuários"
      texto="Cada pessoa entra com a própria senha. Quem esqueceu a senha pede aqui: o administrador define uma nova."
      acao={<BotaoAbrirNovo>+ Novo usuário</BotaoAbrirNovo>}
    />
  );
}

export function ConteudoAdminUsuarios(props: AdminUsuariosProps) {
  return <AdminUsuarios {...props} />;
}

export function VistaAdminUsuarios(props: VistaAdminUsuariosProps) {
  return (
    <>
      <TopoAdminUsuarios />
      <ConteudoAdminUsuarios {...props} />
    </>
  );
}
