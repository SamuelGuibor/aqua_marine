import { AdminBotoes, type AdminBotoesProps } from "@/components/admin/AdminBotoes";
import { BotaoAbrirNovo } from "@/components/admin/BotaoAbrirNovo";
import { TopoAdmin } from "@/components/admin/CascaAdmin";

// Admin › Botões ESP32 (SCRUM-89). Sem quadro no protótipo: a casca e as medidas de Admin › Tablets. Vista pura:
// recebe a lista, as mesas e as ações por props. A página real deixa o topo no shell estático e põe a lista e o
// painel, que se atualizam sozinhos (AdminBotoesAoVivo), em <Suspense>.

export type { AcoesAdminBotoes, AdminBotoesProps, InicialAdminBotoes, ModoBotao } from "@/components/admin/AdminBotoes";
export type { BotaoAdmin, PainelDeBotoes } from "@/components/admin/botoes-tela";

export type VistaAdminBotoesProps = AdminBotoesProps;

export function TopoAdminBotoes() {
  return (
    <TopoAdmin
      titulo="Botões ESP32"
      texto="Cada aperto soma uma placa na mesa do botão, sem tocar no tablet."
      acao={<BotaoAbrirNovo>+ Novo botão</BotaoAbrirNovo>}
    />
  );
}

export function VistaAdminBotoes(props: VistaAdminBotoesProps) {
  return (
    <>
      <TopoAdminBotoes />
      <AdminBotoes {...props} />
    </>
  );
}
