// Filtros do RH · Desempenho (SCRUM-70) e o que fica na URL. Puro: a página liga à URL, a galeria a um estado local.
// `periodo` muda a consulta (navegação); os outros só esmaecem e trocam no lugar (sem ir ao servidor).
import { type PeriodoDesempenho, lerPeriodoDesempenho, PERIODO_DESEMPENHO_PADRAO } from "@/lib/dominio/desempenho";
import type { SetorId } from "@/lib/dominio/tablets";
import { formatarMedida } from "@/lib/formatar";

export type AbaComposicao = "med" | "ops" | "set";

export type FiltrosDesempenho = {
  periodo: PeriodoDesempenho;
  /** Medida em metros; `null` = Todas. */
  medida: number | null;
  setor: SetorId | null;
  operadora: string | null;
  /** Etiqueta de origem (`Tablet Injetora`, `Lançado pela Administração`). */
  origem: string | null;
  /** Dia tocado no gráfico (`AAAA-MM-DD`). */
  dia: string | null;
  /** Aba da Composição no celular. */
  aba: AbaComposicao;
};

export const FILTROS_PADRAO: FiltrosDesempenho = {
  periodo: PERIODO_DESEMPENHO_PADRAO,
  medida: null,
  setor: null,
  operadora: null,
  origem: null,
  dia: null,
  aba: "med",
};

const SETORES = ["inj", "mon", "tes"] as const;
const ABAS = ["med", "ops", "set"] as const;

type Busca = { get(chave: string): string | null };

/** Os filtros da URL (`?periodo=7d&medida=3&setor=mon&operadora=Maiara&origem=…&dia=2026-11-09&aba=ops`). */
export function lerFiltros(busca: Busca): FiltrosDesempenho {
  const medida = Number(busca.get("medida"));
  const setor = busca.get("setor");
  const aba = busca.get("aba");
  const dia = busca.get("dia");
  return {
    periodo: lerPeriodoDesempenho(busca.get("periodo")),
    medida: Number.isInteger(medida) && medida > 0 ? medida : null,
    setor: (SETORES as readonly string[]).includes(setor ?? "") ? (setor as SetorId) : null,
    operadora: busca.get("operadora") || null,
    origem: busca.get("origem") || null,
    dia: dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : null,
    aba: (ABAS as readonly string[]).includes(aba ?? "") ? (aba as AbaComposicao) : "med",
  };
}

/** As mudanças como parâmetros da URL (o padrão sai da URL). */
export function paraParametros(m: Partial<FiltrosDesempenho>): Record<string, string | null> {
  const p: Record<string, string | null> = {};
  if ("periodo" in m) p.periodo = m.periodo && m.periodo !== PERIODO_DESEMPENHO_PADRAO ? m.periodo : null;
  if ("medida" in m) p.medida = m.medida ? String(m.medida) : null;
  if ("setor" in m) p.setor = m.setor ?? null;
  if ("operadora" in m) p.operadora = m.operadora ?? null;
  if ("origem" in m) p.origem = m.origem ?? null;
  if ("dia" in m) p.dia = m.dia ?? null;
  if ("aba" in m) p.aba = m.aba && m.aba !== "med" ? m.aba : null;
  return p;
}

/** Filtros de "Mais filtros" ativos (o selo do botão no PC e no tablet). */
export const contarMaisFiltros = (f: FiltrosDesempenho) => Number(f.operadora !== null) + Number(f.origem !== null);

/** Todos os filtros ativos (o selo do botão "Filtros" do celular): período diferente de Mês conta 1. */
export const contarFiltros = (f: FiltrosDesempenho) =>
  Number(f.periodo !== PERIODO_DESEMPENHO_PADRAO) + Number(f.medida !== null) + Number(f.setor !== null) + contarMaisFiltros(f);

const NOME_DO_SETOR_NO_FILTRO: Record<SetorId, string> = { inj: "Injetora", mon: "Montagem", tes: "Teste & Emb." };
const NOME_DO_PERIODO: Record<PeriodoDesempenho, string> = {
  hoje: "Hoje",
  "7d": "7 dias",
  mes: "Mês",
  tri: "Trimestre",
  ano: "Ano",
};

export type ChipDesempenho = { chave: keyof FiltrosDesempenho; rotulo: string; soCelular: boolean };

/** Chips de filtro ativo: no PC e no tablet só Operadora e Origem; no celular todos. */
export function chipsDosFiltros(f: FiltrosDesempenho): ChipDesempenho[] {
  const chips: ChipDesempenho[] = [];
  if (f.periodo !== PERIODO_DESEMPENHO_PADRAO) chips.push({ chave: "periodo", rotulo: NOME_DO_PERIODO[f.periodo], soCelular: true });
  if (f.medida !== null) chips.push({ chave: "medida", rotulo: formatarMedida(f.medida, "curta"), soCelular: true });
  if (f.setor !== null) chips.push({ chave: "setor", rotulo: NOME_DO_SETOR_NO_FILTRO[f.setor], soCelular: true });
  if (f.operadora !== null) chips.push({ chave: "operadora", rotulo: f.operadora, soCelular: false });
  if (f.origem !== null) chips.push({ chave: "origem", rotulo: f.origem, soCelular: false });
  return chips;
}

/** O que tirar cada chip volta ao padrão. */
export const tirarFiltro = (chave: keyof FiltrosDesempenho): Partial<FiltrosDesempenho> => ({ [chave]: FILTROS_PADRAO[chave] });

export const OPCOES_PERIODO: readonly { valor: PeriodoDesempenho; texto: string }[] = [
  { valor: "hoje", texto: "Hoje" },
  { valor: "7d", texto: "7 dias" },
  { valor: "mes", texto: "Mês" },
  { valor: "tri", texto: "Trimestre" },
  { valor: "ano", texto: "Ano" },
];

export const OPCOES_SETOR: readonly { valor: SetorId | null; texto: string }[] = [
  { valor: null, texto: "Todos" },
  { valor: "inj", texto: "Injetora" },
  { valor: "mon", texto: "Montagem" },
  { valor: "tes", texto: "Teste & Emb." },
];
