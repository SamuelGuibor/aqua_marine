import type { Metadata } from "next";
import { Suspense } from "react";

import { EsqueletoAdmin } from "@/components/admin/EsqueletoAdmin";
import { NOME_DO_PAPEL, quandoCompleto, quandoCurto } from "@/components/admin/formatos";
import {
  type AcaoRegistrada,
  ConteudoAdminRegistro,
  PERIODO_PADRAO,
  TopoAdminRegistro,
} from "@/components/vistas/VistaAdminRegistro";
import { camposDe, ehGrupo, textoDaAcao, textoDoOnde } from "@/lib/auditoria/nomes";
import { paginaExigeAdmin } from "@/lib/auth/acesso";
import { ehPeriodo, type LinhaDoRegistro, registroParaAdmin } from "@/lib/consultas/registro";

// Admin › Registro de ações (SCRUM-43). Shell estático: barra (layout) e título. Atrás do <Suspense>:
// a sessão de admin, os filtros (?periodo=hoje|7|30, ?tipo=<grupo>) e a lista, sem cache, 50 por vez
// (?pagina=N mostra N × 50). A ação aberta (?acao=<id>) é lida no cliente.

export const metadata: Metadata = { title: "Registro de ações · Admin · AquaPulse" };

export default function PaginaRegistroDeAcoes({ searchParams }: PageProps<"/admin/registro-de-acoes">) {
  return (
    <>
      <TopoAdminRegistro />
      <Suspense fallback={<EsqueletoAdmin rotulo="Carregando o registro de ações" />}>
        <Registro searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const um = (valor: string | string[] | undefined) => (Array.isArray(valor) ? valor[0] : valor);

function quemFez(l: LinhaDoRegistro): Pick<AcaoRegistrada, "quem" | "quemDetalhe"> {
  if (l.ator === "usuario") {
    return { quem: l.quemNome ?? "Usuário", quemDetalhe: l.quemPapel ? NOME_DO_PAPEL[l.quemPapel] : undefined };
  }
  if (l.ator === "tablet") return { quem: l.quemNome ?? "Tablet", quemDetalhe: "Tablet" };
  if (l.ator === "botao") return { quem: "Botão ESP32" };
  return { quem: "Sistema" };
}

async function Registro({ searchParams }: Pick<PageProps<"/admin/registro-de-acoes">, "searchParams">) {
  await paginaExigeAdmin();
  const busca = await searchParams;
  const periodoPedido = um(busca.periodo);
  const periodo = ehPeriodo(periodoPedido) ? periodoPedido : PERIODO_PADRAO;
  const tipo = um(busca.tipo);
  const grupo = ehGrupo(tipo) ? tipo : null;
  const pagina = Math.max(1, Math.min(40, Math.trunc(Number(um(busca.pagina))) || 1));

  const agora = new Date();
  const { itens, temMais } = await registroParaAdmin({ periodo, grupo, paginas: pagina, agora });

  return (
    <ConteudoAdminRegistro
      periodo={periodo}
      grupo={grupo}
      pagina={pagina}
      temMais={temMais}
      itens={itens.map((l) => ({
        id: String(l.id),
        quando: quandoCurto(l.ocorridoEm, agora),
        quandoCompleto: quandoCompleto(l.ocorridoEm),
        ...quemFez(l),
        acao: textoDaAcao(l.acao),
        onde: textoDoOnde(l.entidade, l.ondeNome),
        antes: camposDe(l.antes),
        depois: camposDe(l.depois),
      }))}
    />
  );
}
