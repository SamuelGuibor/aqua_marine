import { VistaAdminBotoes } from "@/components/vistas/VistaAdminBotoes";
import { VistaAdminRegistro } from "@/components/vistas/VistaAdminRegistro";
import { VistaAdminTablets } from "@/components/vistas/VistaAdminTablets";
import { VistaAdminUsuarios } from "@/components/vistas/VistaAdminUsuarios";
import { adminBotoes } from "@/lib/exemplos/admin-botoes";
import { adminRegistro } from "@/lib/exemplos/admin-registro";
import { adminTablets } from "@/lib/exemplos/admin-tablets";
import { adminUsuarios } from "@/lib/exemplos/admin-usuarios";
import type { EstadoDe } from "@/lib/telas/registro";

import { CascaAdmin } from "./CascaAdmin";
import { qrsDosTablets } from "./qr";

// As telas do Admin na galeria /dev/telas: a vista com os valores de exemplo, dentro da mesma
// casca do layout de app/(admin). O QR é gerado aqui no servidor, como na página real. Sem ações:
// os botões só trocam o que aparece.

export async function GaleriaAdminTablets({ estado }: { estado: string }) {
  const exemplo = adminTablets[estado as EstadoDe<"admin-tablets">] ?? adminTablets.padrao;
  return (
    <CascaAdmin abaAtiva="tablets">
      <VistaAdminTablets {...exemplo} qrs={await qrsDosTablets(exemplo.tablets)} />
    </CascaAdmin>
  );
}

export function GaleriaAdminBotoes({ estado }: { estado: string }) {
  const exemplo = adminBotoes[estado as EstadoDe<"admin-botoes">] ?? adminBotoes.padrao;
  return (
    <CascaAdmin abaAtiva="botoes">
      <VistaAdminBotoes {...exemplo} />
    </CascaAdmin>
  );
}

export function GaleriaAdminUsuarios({ estado }: { estado: string }) {
  const exemplo = adminUsuarios[estado as EstadoDe<"admin-usuarios">] ?? adminUsuarios.padrao;
  return (
    <CascaAdmin abaAtiva="usuarios">
      <VistaAdminUsuarios {...exemplo} />
    </CascaAdmin>
  );
}

export function GaleriaAdminRegistro({ estado }: { estado: string }) {
  const exemplo = adminRegistro[estado as EstadoDe<"admin-registro">] ?? adminRegistro.padrao;
  return (
    <CascaAdmin abaAtiva="registro">
      <VistaAdminRegistro {...exemplo} />
    </CascaAdmin>
  );
}
