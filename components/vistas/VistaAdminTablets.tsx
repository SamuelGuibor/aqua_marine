import { AdminTablets, type AdminTabletsProps } from "@/components/admin/AdminTablets";
import { BotaoAbrirNovo } from "@/components/admin/BotaoAbrirNovo";
import { TopoAdmin } from "@/components/admin/CascaAdmin";

// Admin › Tablets (SCRUM-41, quadros Tela-AdminTablets-*). Vista pura: recebe a lista, o QR de cada
// tablet e as ações por props. A casca (barra do Admin) é a CascaAdmin, do layout de app/(admin)
// e da galeria. A página real deixa o topo no shell estático e põe a lista e o painel em <Suspense>.

export type {
  AcoesAdminTablets,
  AdminTabletsProps,
  InicialAdminTablets,
  ModoTablet,
  TabletAdmin,
} from "@/components/admin/AdminTablets";

export type VistaAdminTabletsProps = AdminTabletsProps;

export function TopoAdminTablets() {
  return (
    <TopoAdmin
      titulo="Tablets"
      texto="Cada tablet fica ligado a um setor. O nome dele aparece no histórico como origem dos registros."
      acao={<BotaoAbrirNovo>+ Novo tablet</BotaoAbrirNovo>}
    />
  );
}

/** A lista e o painel (a parte que lê o banco na página real). */
export function ConteudoAdminTablets(props: AdminTabletsProps) {
  return <AdminTablets {...props} />;
}

export function VistaAdminTablets(props: VistaAdminTabletsProps) {
  return (
    <>
      <TopoAdminTablets />
      <ConteudoAdminTablets {...props} />
    </>
  );
}
