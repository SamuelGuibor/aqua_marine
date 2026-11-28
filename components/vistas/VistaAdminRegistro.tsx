import Link from "next/link";

import { AdminRegistro, type AcaoRegistrada } from "@/components/admin/AdminRegistro";
import { TopoAdmin } from "@/components/admin/CascaAdmin";
import { classesDoBotao, Segmentado } from "@/components/base";
import { GRUPOS, type GrupoAcao, NOME_DO_GRUPO } from "@/lib/auditoria/nomes";
import { plural } from "@/lib/formatar";

// Admin › Registro de ações (SCRUM-43). Sem quadro no protótipo: a casca e as medidas de Admin › Tablets.
// Filtros de período e de tipo são links na URL (?periodo=, ?tipo=); 50 por vez com "Carregar mais"
// (?pagina= soma 50). Vista pura: a página lê o banco e entrega as linhas em texto pronto.

export type { AcaoRegistrada, CampoDoRegistro } from "@/components/admin/AdminRegistro";

export type PeriodoRegistro = "hoje" | "7" | "30";

export type VistaAdminRegistroProps = {
  itens: readonly AcaoRegistrada[];
  periodo: PeriodoRegistro;
  grupo: GrupoAcao | null;
  /** Páginas de 50 já mostradas. */
  pagina: number;
  temMais: boolean;
  /** Caminho dos links (a galeria passa o dela). */
  caminho?: string;
  /** Outros parâmetros da URL que os links mantêm (a galeria passa `estado`). */
  outrosParametros?: Record<string, string>;
  acaoInicial?: string;
};

export const PERIODO_PADRAO: PeriodoRegistro = "7";

const PERIODOS = [
  { valor: "hoje", texto: "Hoje" },
  { valor: "7", texto: "7 dias", titulo: "Últimos 7 dias" },
  { valor: "30", texto: "30 dias", titulo: "Últimos 30 dias" },
] as const;

const TIPOS = [{ valor: "todos", texto: "Todos" }, ...GRUPOS.map((g) => ({ valor: g, texto: NOME_DO_GRUPO[g] }))];

export function TopoAdminRegistro() {
  return (
    <TopoAdmin
      titulo="Registro de ações"
      texto="Quem fez o quê no sistema, da ação mais nova para a mais antiga. Os toques de produção ficam nos históricos."
    />
  );
}

function hrefCom(caminho: string, parametros: Record<string, string | undefined>) {
  const busca = new URLSearchParams();
  for (const [chave, valor] of Object.entries(parametros)) if (valor !== undefined) busca.set(chave, valor);
  const texto = busca.toString();
  return texto ? `${caminho}?${texto}` : caminho;
}

/** Filtros, lista, painel e "Carregar mais" (a parte que lê o banco na página real). */
export function ConteudoAdminRegistro({
  itens,
  periodo,
  grupo,
  pagina,
  temMais,
  caminho = "/admin/registro-de-acoes",
  outrosParametros = {},
  acaoInicial,
}: VistaAdminRegistroProps) {
  // Trocar filtro volta para a primeira página e fecha a ação aberta.
  const atuais = {
    ...outrosParametros,
    periodo: periodo === PERIODO_PADRAO ? undefined : periodo,
    tipo: grupo ?? undefined,
  };
  const hrefMais = hrefCom(caminho, { ...atuais, pagina: String(pagina + 1) });

  return (
    <>
      <div className="flex flex-col gap-3 tablet:flex-row tablet:flex-wrap tablet:items-center">
        <div className="w-full tablet:w-auto">
          <Segmentado
            rotulo="Período"
            opcoes={PERIODOS}
            valor={periodo}
            parametro="periodo"
            valorPadrao={PERIODO_PADRAO}
            caminho={caminho}
            parametrosAtuais={atuais}
            altura={48}
            larguraTotal
          />
        </div>
        <div className="w-full min-w-0 tablet:w-auto">
          <Segmentado
            rotulo="Tipo de ação"
            opcoes={TIPOS}
            valor={grupo ?? "todos"}
            parametro="tipo"
            valorPadrao="todos"
            caminho={caminho}
            parametrosAtuais={atuais}
            altura={48}
            // Sem caber numa linha (celular, tablet em pé), as opções quebram em vez de rolar de lado.
            className="flex-wrap"
          />
        </div>
      </div>

      <AdminRegistro
        itens={itens}
        acaoInicial={acaoInicial}
        vazio={grupo ? `Nenhuma ação de ${NOME_DO_GRUPO[grupo]} neste período.` : "Nenhuma ação neste período."}
        rodapeDaLista={
          <div className="flex flex-col items-stretch gap-3 tablet:flex-row tablet:items-center">
            <p className="text-15 text-texto-apoio">
              {temMais
                ? `Mostrando as ${plural(itens.length, "ação mais nova", "ações mais novas")}.`
                : `${plural(itens.length, "ação", "ações")} no período.`}
            </p>
            {temMais && (
              <Link
                href={hrefMais}
                replace
                scroll={false}
                className={classesDoBotao({ variante: "contorno", altura: 52, texto: 17 })}
              >
                Carregar mais 50
              </Link>
            )}
          </div>
        }
      />
    </>
  );
}

export function VistaAdminRegistro(props: VistaAdminRegistroProps) {
  return (
    <>
      <TopoAdminRegistro />
      <ConteudoAdminRegistro {...props} />
    </>
  );
}
