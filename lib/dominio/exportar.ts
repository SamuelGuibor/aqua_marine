// Exportar (SCRUM-81): do filtro do painel aos blocos de cada relatório, e dos blocos ao CSV. Puro: sem banco, sem
// `next/*`, sem relógio. Os números do "Relatório mensal" vêm de `Desempenho` (SCRUM-69), os mesmos da tela.
import { formatarDuracao } from "../formatar";
import { celula } from "./historico-csv";
import {
  type Desempenho,
  type ExtrasDoDesempenho,
  ROTULO_PERDA,
} from "./desempenho";
import { diasEntre, type HistoricoDoSetor, somarDias } from "./historico";
import type { SetorId } from "./tablets";

export const TIPOS_EXPORTAR = ["mensal", "operadoras", "perdas", "estoque", "fechamentos"] as const;
export type TipoExportar = (typeof TIPOS_EXPORTAR)[number];
export const FORMATOS_EXPORTAR = ["pdf", "xlsx", "csv"] as const;
export type FormatoExportar = (typeof FORMATOS_EXPORTAR)[number];
export const SECOES = ["resumo", "setor", "medida", "perdas", "operadoras", "atencao"] as const;
export type SecaoExportar = (typeof SECOES)[number];

export const NOME_DO_TIPO: Record<TipoExportar, string> = {
  mensal: "Relatório mensal",
  operadoras: "Produção por operadora",
  perdas: "Perdas e defeitos",
  estoque: "Pacotes e estoque",
  fechamentos: "Fechamentos e correções",
};

export const NOME_DA_SECAO: Record<SecaoExportar, string> = {
  resumo: "Resumo do período",
  setor: "Por setor e meta do mês",
  medida: "Por medida",
  perdas: "Perdas e defeitos",
  operadoras: "Montagem por operadora",
  atencao: "Pontos de atenção",
};

export const NOME_DO_SETOR: Record<SetorId, string> = { inj: "Injetora", mon: "Montagem", tes: "Teste & Embalagem" };

export type CelulaExportar = string | number | null;
export type Bloco = { id: string; titulo: string; colunas: string[]; linhas: CelulaExportar[][] };

export type EscolhaDePeriodo =
  | { tipo: "mes" }
  | { tipo: "anterior" }
  | { tipo: "7d" }
  | { tipo: "datas"; de: string; ate: string };

export type FiltrosExportar = {
  tipo: TipoExportar;
  periodo: EscolhaDePeriodo;
  /** Comprimento da medida em metros; nulo = todas. */
  medida: number | null;
  setores: SetorId[];
  secoes: SecaoExportar[];
  formato: FormatoExportar;
};

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const ddmmaaaa = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeDoMes = (dia: string) => `${MESES[Number(dia.slice(5, 7)) - 1]} ${dia.slice(0, 4)}`;
const ultimoDiaDoMes = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);

/**
 * Trecho (`de`..`ate`, ambos incluídos) da escolha. "Mês" vai do dia 1 até ontem; "7 dias" são os 7 dias até ontem
 * (hoje nunca entra). Devolve `null` quando não há trecho (dia 1 do mês, datas ainda vazias ou "De" depois de "Até").
 */
export function resolverPeriodo(escolha: EscolhaDePeriodo, hoje: string): { de: string; ate: string } | null {
  const ontem = somarDias(hoje, -1);
  if (escolha.tipo === "7d") return { de: somarDias(hoje, -7), ate: ontem };
  if (escolha.tipo === "mes") {
    const de = `${hoje.slice(0, 7)}-01`;
    return de <= ontem ? { de, ate: ontem } : null;
  }
  if (escolha.tipo === "anterior") {
    const fim = somarDias(`${hoje.slice(0, 7)}-01`, -1);
    return { de: `${fim.slice(0, 7)}-01`, ate: fim };
  }
  if (!DIA.test(escolha.de) || !DIA.test(escolha.ate) || escolha.de > escolha.ate) return null;
  return { de: escolha.de, ate: escolha.ate < hoje ? escolha.ate : ontem };
}

/** O período do documento em duas linhas: ("Novembro 2026", "até 09/11 · 5 dias"). */
export function rotuloDoPeriodo(escolha: EscolhaDePeriodo, trecho: { de: string; ate: string } | null, dias: number): [string, string] {
  if (!trecho) return [escolha.tipo === "datas" ? "Escolha as datas" : "Sem período", ""];
  const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  if (escolha.tipo === "mes" || escolha.tipo === "anterior") {
    const titulo = nomeDoMes(trecho.de);
    return [titulo[0].toUpperCase() + titulo.slice(1), `até ${dm(trecho.ate)} · ${dias} ${dias === 1 ? "dia" : "dias"}`];
  }
  return [escolha.tipo === "7d" ? "Últimos 7 dias" : `${ddmmaaaa(trecho.de)} a ${ddmmaaaa(trecho.ate)}`, `${dm(trecho.de)} a ${dm(trecho.ate)}`];
}

/** `aquapulse_<tipo>_<periodo>_<todas|Nm>.<ext>` */
export function nomeDoArquivo(f: Pick<FiltrosExportar, "tipo" | "medida" | "formato">, trecho: { de: string; ate: string }): string {
  const inteiroDoMes = trecho.de.endsWith("-01") && trecho.ate === ultimoDiaDoMes(Number(trecho.de.slice(0, 4)), Number(trecho.de.slice(5, 7)));
  const periodo = inteiroDoMes || trecho.de.slice(0, 7) === trecho.ate.slice(0, 7) && trecho.de.endsWith("-01") ? trecho.de.slice(0, 7) : `${trecho.de}_${trecho.ate}`;
  const medida = f.medida === null ? "todas" : `${String(f.medida).replace(".", ",")}m`;
  return `aquapulse_${f.tipo}_${periodo}_${medida}.${f.formato}`;
}

/** Valida o que veio do cliente além do formato (datas coerentes, ao menos um setor). */
export function erroDosFiltros(f: FiltrosExportar): "sem_setor" | "datas_invalidas" | null {
  if (f.setores.length === 0) return "sem_setor";
  if (f.periodo.tipo === "datas" && (!DIA.test(f.periodo.de) || !DIA.test(f.periodo.ate) || f.periodo.de > f.periodo.ate)) return "datas_invalidas";
  return null;
}

// ---------------------------------------------------------------------------
// Dados de entrada
// ---------------------------------------------------------------------------

export type MovimentoDeEstoque = { dia: string; tipo: string; medida: number; pacotes: number; placas: number; reservado: number; op: string | null };
export type AcaoDeFechamento = { dia: string; hora: string; acao: string; quem: string; entidade: string | null; setor: string | null };

export type DadosDoRelatorio = {
  desempenho: Desempenho;
  historicos: Readonly<Record<SetorId, HistoricoDoSetor>>;
  extras: ExtrasDoDesempenho;
  /** `medida.id` → comprimento em metros. */
  medidas: ReadonlyMap<number, number>;
  movimentos: readonly MovimentoDeEstoque[];
  acoes: readonly AcaoDeFechamento[];
  /** O período é o mês corrente até ontem: a coluna "Meta" usa a meta do mês (5.670), não os dias com produção. */
  metaDoMes: boolean;
};

export type Relatorio = {
  tipo: TipoExportar;
  titulo: string;
  periodo: [string, string];
  medida: number | null;
  setores: SetorId[];
  blocos: Bloco[];
  semDados: boolean;
};

const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const rotuloMedida = (m: number) => `${String(m).replace(".", ",")} m`;
const dentro = (dia: string, de: string, ate: string) => dia >= de && dia <= ate;
const pct = (n: number | null) => (n === null ? null : n);
const TRACO = "—";

function blocosMensal(d: DadosDoRelatorio, f: FiltrosExportar): Bloco[] {
  const dp = d.desempenho;
  const unica = f.medida === null ? null : dp.porMedida.find((m) => m.medida === f.medida) ?? null;
  const blocos: Bloco[] = [];
  const quer = (s: SecaoExportar) => f.secoes.includes(s);

  if (quer("resumo")) {
    const linhas: CelulaExportar[][] = unica
      ? [
          ["Placas boas", unica.placasBoas],
          ["Área (m²)", unica.areaM2],
          ["Perdas", unica.perdas],
          ["Perdas (%)", pct(unica.perdasPct)],
          ["Participação (%)", pct(unica.participacaoPct)],
        ]
      : [
          ["Placas", dp.numeros.placas],
          ["Área (m²)", dp.numeros.areaM2],
          ["Perdas", dp.numeros.perdas],
          ["Perdas (%)", pct(dp.numeros.perdasPct)],
          ["Produtivo", formatarDuracao(dp.numeros.produtivoMin)],
        ];
    blocos.push({ id: "resumo", titulo: NOME_DA_SECAO.resumo, colunas: ["Indicador", "Valor"], linhas });
  }

  if (quer("setor") && f.setores.length > 0) {
    const linhas = f.setores.map((s) => {
      if (f.medida !== null) return [NOME_DO_SETOR[s], TRACO, TRACO, TRACO];
      const comp = dp.composicao.setores.find((x) => x.setorId === s);
      const meta = d.metaDoMes
        ? dp.metas.setores.find((x) => x.setorId === s)?.pct ?? null
        : porMetaDosDias(dp, s);
      return [NOME_DO_SETOR[s], comp?.valor ?? 0, comp?.areaM2 ?? 0, meta];
    });
    blocos.push({ id: "setor", titulo: NOME_DA_SECAO.setor, colunas: ["Setor", "Placas", "Área (m²)", "Meta (%)"], linhas });
  }

  if (quer("medida")) {
    const linhas = dp.porMedida
      .filter((m) => (f.medida === null || m.medida === f.medida) && (m.placasBoas > 0 || m.perdas > 0))
      .toSorted((a, b) => b.placasBoas - a.placasBoas || a.medida - b.medida)
      .map((m) => [rotuloMedida(m.medida), m.placasBoas, m.perdas, pct(m.perdasPct)]);
    blocos.push({ id: "medida", titulo: NOME_DA_SECAO.medida, colunas: ["Medida", "Placas", "Perdas", "Erro (%)"], linhas });
  }

  if (quer("operadoras") && f.setores.includes("mon") && f.medida === null) {
    blocos.push({
      id: "operadoras",
      titulo: NOME_DA_SECAO.operadoras,
      colunas: ["Operadora", "Montadas", "Participação (%)"],
      linhas: dp.composicao.operadoras.map((o) => [o.nome, o.montadas, pct(o.pct)]),
    });
  }

  if (quer("perdas")) {
    const e = dp.eficiencia;
    blocos.push({
      id: "perdas",
      titulo: NOME_DA_SECAO.perdas,
      colunas: ["Item", "Quantidade", "%"],
      linhas: [
        ["Perdas no período", unica ? unica.perdas : dp.numeros.perdas, unica ? pct(unica.perdasPct) : pct(dp.numeros.perdasPct)],
        ["Caninho (teste)", f.medida === null ? e.caninho : TRACO, null],
        ["Cabeçote (teste)", f.medida === null ? e.cabecote : TRACO, null],
      ],
    });
  }

  if (quer("atencao")) {
    const frases = pontosDeAtencao(dp);
    blocos.push({ id: "atencao", titulo: NOME_DA_SECAO.atencao, colunas: ["Ponto de atenção"], linhas: frases.map((x) => [x]) });
  }
  return blocos;
}

/** % da meta de um setor sobre a meta dos dias com produção (períodos que não são o mês corrente). */
function porMetaDosDias(dp: Desempenho, s: SetorId): number | null {
  const cs = Object.values(dp.celulas).filter((c) => c.setorId === s);
  const meta = cs.reduce((t, c) => t + c.meta, 0);
  return meta > 0 ? Math.round((cs.reduce((t, c) => t + c.valor, 0) / meta) * 100) : null;
}

/** Regras do card: perda do último dia maior que a do primeiro; aprovação no teste abaixo de 90%. */
export function pontosDeAtencao(dp: Desempenho): string[] {
  const frases: string[] = [];
  const dias = dp.serie.dias.filter((x) => x.perdasPct !== null);
  const primeiro = dias[0];
  const ultimo = dias.at(-1);
  if (primeiro && ultimo && primeiro.dia !== ultimo.dia && (ultimo.perdasPct ?? 0) > (primeiro.perdasPct ?? 0)) {
    frases.push(
      `Perdas subindo: ${String(primeiro.perdasPct).replace(".", ",")}% em ${ddmm(primeiro.dia)} para ${String(ultimo.perdasPct).replace(".", ",")}% em ${ddmm(ultimo.dia)}.`,
    );
  }
  const a = dp.eficiencia.aprovacao;
  if (a !== null && a < 90) frases.push(`Aprovação no teste em ${String(a).replace(".", ",")}%.`);
  return frases;
}

function blocosOperadoras(d: DadosDoRelatorio, f: FiltrosExportar): Bloco[] {
  if (!f.setores.includes("mon")) return [];
  const { de, ate } = d.desempenho;
  const linhas: CelulaExportar[][] = [];
  for (const dia of d.historicos.mon.dias.filter((x) => dentro(x.dia, de, ate)).toSorted((a, b) => a.dia.localeCompare(b.dia))) {
    for (const o of dia.montagem?.porOperadora ?? []) {
      for (const l of o.linhas.filter((x) => f.medida === null || x.medida === f.medida)) {
        linhas.push([ddmmaaaa(dia.dia), o.nome, rotuloMedida(l.medida), l.placas]);
      }
    }
  }
  return [{ id: "operadoras", titulo: "Montagem por pessoa, medida e dia", colunas: ["Data", "Operadora", "Medida", "Placas"], linhas }];
}

function blocosPerdas(d: DadosDoRelatorio, f: FiltrosExportar): Bloco[] {
  const { de, ate } = d.desempenho;
  const blocos: Bloco[] = [];
  if (f.setores.includes("inj")) {
    const linhas = d.extras.perdasInj
      .filter((p) => dentro(p.dia, de, ate))
      .map((p) => ({ ...p, comp: d.medidas.get(p.medidaId) ?? p.medidaId }))
      .filter((p) => f.medida === null || p.comp === f.medida)
      .toSorted((a, b) => a.dia.localeCompare(b.dia) || a.comp - b.comp)
      .map((p) => [ddmmaaaa(p.dia), rotuloMedida(p.comp), ROTULO_PERDA[p.tipo] ?? p.tipo, p.quantidade]);
    blocos.push({ id: "perdas-inj", titulo: "Injetora", colunas: ["Data", "Medida", "Tipo", "Quantidade"], linhas });
  }
  if (f.setores.includes("tes")) {
    const linhas: CelulaExportar[][] = [];
    for (const dia of d.historicos.tes.dias.filter((x) => dentro(x.dia, de, ate)).toSorted((a, b) => a.dia.localeCompare(b.dia))) {
      for (const m of dia.teste?.porMedida ?? []) {
        if (f.medida !== null && m.medida !== f.medida) continue;
        if (m.defeitos === 0 && m.caninho === 0 && m.cabecote === 0) continue;
        linhas.push([ddmmaaaa(dia.dia), rotuloMedida(m.medida), m.defeitos, m.caninho, m.cabecote]);
      }
    }
    blocos.push({ id: "perdas-tes", titulo: "Teste & Embalagem", colunas: ["Data", "Medida", "Defeitos", "Caninho", "Cabeçote"], linhas });
  }
  return blocos;
}

const ROTULO_MOVIMENTO: Record<string, string> = {
  entrada: "Entrada",
  reserva: "Reserva",
  liberacao: "Liberação",
  expedicao: "Expedição",
  ajuste: "Ajuste",
  saldo_inicial: "Saldo inicial",
};

function blocosEstoque(d: DadosDoRelatorio, f: FiltrosExportar): Bloco[] {
  const { de, ate } = d.desempenho;
  const movs = d.movimentos.filter((m) => dentro(m.dia, de, ate) && (f.medida === null || m.medida === f.medida));
  const ordenados = movs.toSorted((a, b) => a.dia.localeCompare(b.dia) || a.medida - b.medida);
  const saldo = new Map<number, { pacotes: number; placas: number; reservado: number }>();
  for (const m of movs) {
    const s = saldo.get(m.medida) ?? { pacotes: 0, placas: 0, reservado: 0 };
    s.pacotes += m.pacotes;
    s.placas += m.placas;
    s.reservado += m.reservado;
    saldo.set(m.medida, s);
  }
  return [
    {
      id: "movimentos",
      titulo: "Entradas, reservas por OP e expedições",
      colunas: ["Data", "Movimento", "Medida", "Pacotes", "Placas", "OP"],
      linhas: ordenados.map((m) => [ddmmaaaa(m.dia), ROTULO_MOVIMENTO[m.tipo] ?? m.tipo, rotuloMedida(m.medida), m.pacotes, m.placas, m.op]),
    },
    {
      id: "saldo",
      titulo: "Variação por medida no período",
      colunas: ["Medida", "Pacotes", "Placas", "Reservado"],
      linhas: [...saldo].toSorted((a, b) => a[0] - b[0]).map(([m, s]) => [rotuloMedida(m), s.pacotes, s.placas, s.reservado]),
    },
  ];
}

const ROTULO_ACAO: Record<string, string> = {
  "jornada.fechada": "Dia fechado",
  "jornada.reaberta": "Dia reaberto",
  "jornada.revisada": "Dia revisado",
  "registro.corrigido": "Registro corrigido",
  "dia.lancado": "Dia lançado pelo RH",
  "lote.reaberto": "Lote reaberto",
};
export const ACOES_DE_FECHAMENTO = Object.keys(ROTULO_ACAO);

function blocosFechamentos(d: DadosDoRelatorio, f: FiltrosExportar): Bloco[] {
  const { de, ate } = d.desempenho;
  const linhas = d.acoes
    .filter((a) => dentro(a.dia, de, ate) && (a.setor === null || f.setores.includes(a.setor as SetorId)))
    .toSorted((a, b) => a.dia.localeCompare(b.dia) || a.hora.localeCompare(b.hora))
    .map((a) => [ddmmaaaa(a.dia), a.hora, a.setor ? NOME_DO_SETOR[a.setor as SetorId] ?? a.setor : null, ROTULO_ACAO[a.acao] ?? a.acao, a.quem]);
  return [{ id: "fechamentos", titulo: "Quem fechou ou corrigiu", colunas: ["Data", "Hora", "Setor", "O que foi feito", "Quem"], linhas }];
}

/** Monta o relatório do tipo pedido. Tipo sem nenhuma linha de dado vira `semDados` (nenhum arquivo é gerado). */
export function montarRelatorio(d: DadosDoRelatorio, f: FiltrosExportar, trecho: { de: string; ate: string }): Relatorio {
  const blocos =
    f.tipo === "mensal" ? blocosMensal(d, f)
    : f.tipo === "operadoras" ? blocosOperadoras(d, f)
    : f.tipo === "perdas" ? blocosPerdas(d, f)
    : f.tipo === "estoque" ? blocosEstoque(d, f)
    : blocosFechamentos(d, f);
  const comDado = f.tipo === "mensal" ? !d.desempenho.semDados : blocos.some((b) => b.linhas.length > 0);
  return {
    tipo: f.tipo,
    titulo: NOME_DO_TIPO[f.tipo],
    periodo: rotuloDoPeriodo(f.periodo, trecho, diasEntre(trecho.de, trecho.ate).length),
    medida: f.medida,
    setores: f.setores,
    blocos,
    semDados: !comDado,
  };
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/** Um arquivo só, com os blocos em sequência, cada um com uma linha de título. `;`, UTF-8 com BOM, vírgula decimal. */
export function csvDoRelatorio(r: Relatorio): string {
  const linhas: string[] = [];
  for (const b of r.blocos) {
    if (linhas.length > 0) linhas.push("");
    linhas.push(celula(b.titulo));
    linhas.push(b.colunas.map(celula).join(";"));
    for (const l of b.linhas) linhas.push(l.map(celula).join(";"));
  }
  return `﻿${linhas.join("\r\n")}\r\n`;
}
