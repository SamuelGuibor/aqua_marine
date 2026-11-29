import Link from "next/link";
import type { ComponentType, ReactNode } from "react";

import {
  GaleriaAdminBotoes,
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
import { VistaInjetoraDeExemplo } from "@/components/vistas/VistaInjetora";
import { injetora } from "@/lib/exemplos/injetora";
// [importa: teste]
import { VistaTesteDeExemplo } from "@/components/vistas/VistaTeste";
import { teste } from "@/lib/exemplos/teste";
// [importa: montagem]
import { GaleriaMesas, GaleriaMontagem } from "@/components/vistas/GaleriaMontagem";
import { montagem } from "@/lib/exemplos/montagem";
// [importa: mesas]
import { mesas } from "@/lib/exemplos/mesas";
// [importa: historicos]
import { VistaHistInjetora } from "@/components/vistas/VistaHistInjetora";
import { VistaHistMontagem } from "@/components/vistas/VistaHistMontagem";
import { histInjetora } from "@/lib/exemplos/historico";
import { histMontagem } from "@/lib/exemplos/hist-montagem";
import { VistaHistTeste } from "@/components/vistas/VistaHistTeste";
import { histTeste } from "@/lib/exemplos/hist-teste";
// RH (SCRUM-15 em diante): importações de cada tela abaixo da sua marca.
// [importa: rh-navegacao]
import { VistaNavegacaoRH } from "@/components/vistas/VistaNavegacaoRH";
import { rhNavegacao } from "@/lib/exemplos/rh-navegacao";
// [importa: rh-agora]
import { GaleriaAgora } from "@/components/vistas/GaleriaAgora";
import { rhAgora } from "@/lib/exemplos/rh-agora";
// [importa: rh-desempenho]
import { GaleriaDesempenho } from "@/components/vistas/GaleriaDesempenho";
import { rhDesempenho } from "@/lib/exemplos/rh-desempenho";
// [importa: rh-pedidos]
import { GaleriaPedidos } from "@/components/vistas/GaleriaPedidos";
import { rhPedidos } from "@/lib/exemplos/rh-pedidos";
// [importa: rh-pausas]
import { GaleriaPausas } from "@/components/vistas/GaleriaPausas";
import { rhPausas } from "@/lib/exemplos/rh-pausas";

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
  // Admin (SCRUM-41/43/89): a vista dentro da CascaAdmin; key recomeça o estado inicial a cada troca.
  "admin-tablets": (estado) => <GaleriaAdminTablets key={estado} estado={estado} />,
  "admin-botoes": (estado) => <GaleriaAdminBotoes key={estado} estado={estado} />,
  "admin-usuarios": (estado) => <GaleriaAdminUsuarios key={estado} estado={estado} />,
  "admin-registro": (estado) => <GaleriaAdminRegistro key={estado} estado={estado} />,
  // Casca do operador e cabeçalho de tela (SCRUM-45).
  "casca-operador": comExemplos(VistaCascaOperador, cascaOperador),
  "cabecalho-tela": comExemplos(VistaCabecalhoTela, cabecalhoTela),
  // Fábrica (SCRUM-9 a SCRUM-12).
  // [vista: setores]
  setores: comExemplos(VistaSetores, setores),
  // [vista: injetora]
  // key: trocar de estado recomeça a confirmação e os toques locais.
  injetora: (estado) => (
    <VistaInjetoraDeExemplo key={estado} {...injetora[estado as EstadoDe<"injetora">]} />
  ),
  // [vista: teste]
  teste: (estado) => <VistaTesteDeExemplo key={estado} {...teste[estado as EstadoDe<"teste">]} />,
  // [vista: montagem]
  // key: trocar de estado recomeça o estado local (+1, −1, Fechar dia).
  montagem: (estado) => <GaleriaMontagem key={estado} {...montagem[estado as EstadoDe<"montagem">]} />,
  // [vista: mesas]
  mesas: (estado) => <GaleriaMesas key={estado} {...mesas[estado as EstadoDe<"mesas">]} />,
  // [vista: historicos]
  // key: trocar de estado recomeça o dia aberto, a busca e a mensagem de arquivo gerado.
  "hist-injetora": (estado) => <VistaHistInjetora key={estado} {...histInjetora[estado as EstadoDe<"hist-injetora">]} />,
  "hist-montagem": (estado) => <VistaHistMontagem key={estado} {...histMontagem[estado as EstadoDe<"hist-montagem">]} />,
  "hist-teste": (estado) => <VistaHistTeste key={estado} {...histTeste[estado as EstadoDe<"hist-teste">]} />,
  // RH (SCRUM-15 em diante).
  // [vista: rh-navegacao]
  "rh-navegacao": comExemplos(VistaNavegacaoRH, rhNavegacao),
  // [vista: rh-agora]
  // key: trocar de estado recomeça o filtro, o foco, a folha e a dica.
  "rh-agora": (estado) => <GaleriaAgora key={estado} {...rhAgora[estado as EstadoDe<"rh-agora">]} />,
  // [vista: rh-desempenho]
  // key: trocar de estado recomeça os filtros, a folha, a caixa e a dica.
  "rh-desempenho": (estado) => (
    <GaleriaDesempenho key={estado} {...rhDesempenho[estado as EstadoDe<"rh-desempenho">]} />
  ),
  // [vista: rh-pedidos]
  // key: trocar de estado recomeça o filtro, a OP aberta, os painéis, a busca e a dica.
  "rh-pedidos": (estado) => <GaleriaPedidos key={estado} {...rhPedidos[estado as EstadoDe<"rh-pedidos">]} />,
  // [vista: rh-pausas]
  // key: trocar de estado recomeça os filtros, a folha, a dica e os painéis.
  "rh-pausas": (estado) => <GaleriaPausas key={estado} {...rhPausas[estado as EstadoDe<"rh-pausas">]} />,
};
