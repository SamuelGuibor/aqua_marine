import Link from "next/link";
import type { ComponentType, ReactNode } from "react";

import {
  GaleriaAdminRegistro,
  GaleriaAdminTablets,
  GaleriaAdminUsuarios,
} from "@/components/admin/GaleriaAdmin";
import { classeBotaoErro, TelaErro } from "@/components/erros/TelaErro";
import { VistaAreaDeExemplo } from "@/components/vistas/VistaArea";
import { VistaCabecalhoTela } from "@/components/vistas/VistaCabecalhoTela";
import { VistaCascaOperador } from "@/components/vistas/VistaCascaOperador";
import { VistaConfigTablet } from "@/components/vistas/VistaConfigTablet";
import { VistaEntrar } from "@/components/vistas/VistaEntrar";
import { VistaExemplo } from "@/components/vistas/VistaExemplo";
import { area } from "@/lib/exemplos/area";
import { cabecalhoTela, cascaOperador } from "@/lib/exemplos/casca-operador";
import { configTablet } from "@/lib/exemplos/config-tablet";
import { entrar } from "@/lib/exemplos/entrar";
import { exemplo } from "@/lib/exemplos/exemplo";
import type { EstadoDe, NomeDeTela } from "@/lib/telas/registro";
// Fábrica (SCRUM-9 a SCRUM-12): importações de cada tela abaixo da sua marca.
// [importa: setores]
import { VistaSetores } from "@/components/vistas/VistaSetores";
import { setores } from "@/lib/exemplos/setores";
// [importa: injetora]
// [importa: teste]
// [importa: montagem]
// [importa: mesas]

type Montar = (estado: string) => ReactNode;

/** Liga a vista de uma tela aos valores de exemplo de cada estado. */
function comExemplos<P extends object>(
  Vista: ComponentType<P>,
  exemplos: Record<string, P>,
): Montar {
  return function montar(estado) {
    return <Vista {...exemplos[estado]} />;
  };
}

// Uma entrada por tela de lib/telas/registro.ts; se faltar, a checagem de tipos acusa.
export const VISTAS: Record<NomeDeTela, Montar> = {
  exemplo: comExemplos(VistaExemplo, exemplo),
  // Mesmo texto de app/error.tsx e app/not-found.tsx.
  erro: (estado) =>
    estado === "nao-encontrado" ? (
      <TelaErro
        titulo="Página não encontrada"
        texto="O endereço não existe ou foi mudado."
        acao={<Link href="/" className={classeBotaoErro}>Voltar ao início</Link>}
      />
    ) : (
      <TelaErro
        titulo="Algo deu errado"
        texto="Não foi possível mostrar esta tela. Tente de novo; se continuar, chame o responsável."
        acao={<button type="button" className={classeBotaoErro}>Tentar de novo</button>}
      />
    ),
  // key: trocar de estado na galeria recomeça o formulário/cartão (o estado inicial é lido uma vez).
  "config-tablet": (estado) => (
    <VistaConfigTablet key={estado} {...configTablet[estado as EstadoDe<"config-tablet">]} />
  ),
  entrar: (estado) => <VistaEntrar key={estado} {...entrar[estado as EstadoDe<"entrar">]} />,
  area: comExemplos(VistaAreaDeExemplo, area),
  // Admin (SCRUM-41/43): a vista dentro da CascaAdmin; key recomeça o estado inicial a cada troca.
  "admin-tablets": (estado) => <GaleriaAdminTablets key={estado} estado={estado} />,
  "admin-usuarios": (estado) => <GaleriaAdminUsuarios key={estado} estado={estado} />,
  "admin-registro": (estado) => <GaleriaAdminRegistro key={estado} estado={estado} />,
  // Casca do operador e cabeçalho de tela (SCRUM-45).
  "casca-operador": comExemplos(VistaCascaOperador, cascaOperador),
  "cabecalho-tela": comExemplos(VistaCabecalhoTela, cabecalhoTela),
  // Fábrica (SCRUM-9 a SCRUM-12).
  // [vista: setores]
  setores: comExemplos(VistaSetores, setores),
  // [vista: injetora]
  // [vista: teste]
  // [vista: montagem]
  // [vista: mesas]
};
