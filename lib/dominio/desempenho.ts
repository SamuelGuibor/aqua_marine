// RH · Desempenho (SCRUM-69): regras puras, sem banco, `next/*`, relógio ou API de navegador.
// Recebe os históricos por setor (a mesma `montarHistorico` do SCRUM-62: o número da célula é o do histórico), os
// extras do período (pausas com categoria, pacotes por tamanho, perdas por tipo) e a configuração (metas, dias úteis),
// e devolve tudo o que a tela mostra, já quebrado por medida, setor, operadora e origem (a tela só esmaece).
//
// Definições (decisões do card):
// - Placas do período = boas da Injetora + montadas + embaladas (a mesma placa conta nos três setores).
// - Perdas = perdidas da Injetora + defeitos do Teste, cada uma na medida em que foi registrada; o total é a soma
//   das medidas. % = perdas ÷ (placas + perdas).
// - "Por dia" = montadas + embaladas, contra a meta do dia do gráfico (Montagem + Teste, vigente no dia).
// - Metas do mês: o mês do dia de hoje, até ontem. Esperado = dias úteis decorridos ÷ dias úteis do mês.
// - Hoje nunca entra: os trechos terminam ontem.
// - Vazio = `null` (sem dividir por zero).
import { diasUteisDoMes } from "./calendario";
import {
  type DiaDoHistorico,
  diaDaSemana,
  diasEntre,
  type HistoricoDoSetor,
  type MedidaHistorico,
  somarDias,
} from "./historico";
import { ciclosPerdidos, ciclosPorHora, ciclosVazios, eficiencia, placasPorHora, tempoPorCiclo, tempoPorPlaca } from "./injetora";
import {
  aFrente,
  esperado,
  fazPorDia,
  type LinhaMetaSetor,
  metaDoDiaGrafico,
  metaVigente,
  pctMeta,
  precisaPorDia,
  projecao,
  ritmo,
} from "./metas";
import type { TipoRegistro } from "./producao";
import type { SetorId } from "./tablets";
import { aprovacao, distribuicaoPorTamanho, type GrupoPacote, placasPorPacote } from "./teste";
import { resumoPausas } from "./pausas-resumo";
import { diasUteisDecorridos, diasUteisRestantes } from "./tempo";

export const SETORES: readonly SetorId[] = ["inj", "mon", "tes"];

// ---------------------------------------------------------------------------
// Período
// ---------------------------------------------------------------------------

export type PeriodoDesempenho = "hoje" | "7d" | "mes" | "tri" | "ano";
export const PERIODOS_DESEMPENHO: readonly PeriodoDesempenho[] = ["hoje", "7d", "mes", "tri", "ano"];
export const PERIODO_DESEMPENHO_PADRAO: PeriodoDesempenho = "mes";
/** Períodos com grade (os outros mostram "Hoje fica em Agora" ou "Sem dados"). */
export type PeriodoComGrade = "7d" | "mes";

export function lerPeriodoDesempenho(valor: string | string[] | null | undefined): PeriodoDesempenho {
  const v = Array.isArray(valor) ? valor[0] : valor;
  return (PERIODOS_DESEMPENHO as readonly string[]).includes(v ?? "") ? (v as PeriodoDesempenho) : PERIODO_DESEMPENHO_PADRAO;
}

export const temGrade = (p: PeriodoDesempenho): p is PeriodoComGrade => p === "7d" || p === "mes";

/** `7d` = 7 dias corridos até ontem; `mes` = do dia 1 até ontem (no dia 1, trecho vazio: `de` > `ate`). */
export function trechoDoPeriodo(periodo: PeriodoComGrade, hoje: string): { de: string; ate: string } {
  const ontem = somarDias(hoje, -1);
  return periodo === "7d" ? { de: somarDias(hoje, -7), ate: ontem } : { de: `${hoje.slice(0, 7)}-01`, ate: ontem };
}

/** O que a consulta lê de uma vez: o mês corrente (metas) e os 7 dias, até ontem. */
export function trechoDeLeitura(hoje: string): { de: string; ate: string } {
  const mes = trechoDoPeriodo("mes", hoje);
  const sete = trechoDoPeriodo("7d", hoje);
  return { de: mes.de < sete.de ? mes.de : sete.de, ate: sete.ate };
}

/** Meses (`AAAA-MM`) que o trecho toca. */
export function mesesDoTrecho(de: string, ate: string): string[] {
  if (de > ate) return [];
  return [...new Set(diasEntre(de, ate).map((d) => d.slice(0, 7)))];
}

const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
] as const;

export const nomeDoMes = (hoje: string) => MESES[Number(hoje.slice(5, 7)) - 1];

/** `Novembro de 2026`, `Últimos 7 dias`, `Hoje`, `Este trimestre`, `Ano de 2026`. */
export function tituloDoDesempenho(periodo: PeriodoDesempenho, hoje: string): string {
  switch (periodo) {
    case "hoje":
      return "Hoje";
    case "7d":
      return "Últimos 7 dias";
    case "mes":
      return `${nomeDoMes(hoje)} de ${hoje.slice(0, 4)}`;
    case "tri":
      return "Este trimestre";
    case "ano":
      return `Ano de ${hoje.slice(0, 4)}`;
  }
}

/** `09/11`. */
export const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** Selo do título: `5 dias · até 09/11` (Mês) ou `03/11 a 09/11` (7 dias). */
export function seloDoDesempenho(periodo: PeriodoComGrade, de: string, ate: string, dias: readonly string[]): string {
  if (periodo === "7d") return `${ddmm(de)} a ${ddmm(ate)}`;
  const ultimo = dias.at(-1) ?? ate;
  return `${dias.length} ${dias.length === 1 ? "dia" : "dias"} · até ${ddmm(ultimo)}`;
}

const SEMANA_CURTA: Record<string, string> = {
  domingo: "dom", segunda: "seg", terça: "ter", quarta: "qua", quinta: "qui", sexta: "sex", sábado: "sáb",
};
export const semanaCurta = (dia: string) => SEMANA_CURTA[diaDaSemana(dia)];

/** Chave do registro na URL: `inj-0911`. */
export const chaveDoRegistro = (setor: SetorId, dia: string) => `${setor}-${dia.slice(8, 10)}${dia.slice(5, 7)}`;

/** `inj-0911` → setor e `ddmm`; o dia completo sai da lista de dias da tela (o mais recente com aquele `ddmm`). */
export function lerChaveDoRegistro(
  chave: string | null | undefined,
  dias: readonly string[],
  hoje: string,
): { setor: SetorId; dia: string } | null {
  const achado = (chave ?? "").match(/^(inj|mon|tes)-(\d{2})(\d{2})$/);
  if (!achado) return null;
  const [, setor, dd, mm] = achado;
  const naTela = dias.filter((d) => d.slice(8, 10) === dd && d.slice(5, 7) === mm).toSorted().at(-1);
  if (naTela) return { setor: setor as SetorId, dia: naTela };
  // Fora da lista (célula sem dados de outro trecho): o ano do dia mais recente que não passa de ontem.
  const ano = Number(hoje.slice(0, 4));
  const candidato = `${ano}-${mm}-${dd}`;
  const dia = candidato < hoje ? candidato : `${ano - 1}-${mm}-${dd}`;
  return Number.isNaN(Date.parse(dia)) ? null : { setor: setor as SetorId, dia };
}

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------

/** Pausa não planejada do período (minutos inteiros, os de `minutosDaPausa`; aberta conta até o fim do dia dela). */
export type PausaDoPeriodo = {
  setorId: SetorId;
  dia: string;
  /** ISO. */
  inicio: string;
  /** ISO; `null` = ficou aberta (conta até o fim do dia dela). */
  fim: string | null;
  categoriaId: string | null;
  categoria: string | null;
  cor: string | null;
  minutos: number;
};

/** Pacotes do Teste por tamanho (placas ÷ quantidade da linha). */
export type PacotesDoDia = { dia: string; medidaId: number; placasPorPacote: number; pacotes: number };

/** Perdas da Injetora por tipo. */
export type PerdaPorTipo = { dia: string; medidaId: number; tipo: TipoRegistro; quantidade: number };

export type ExtrasDoDesempenho = {
  pausas: readonly PausaDoPeriodo[];
  pacotes: readonly PacotesDoDia[];
  perdasInj: readonly PerdaPorTipo[];
};

export type ConfigDoDesempenho = {
  /** `meta_setor` dos três setores com `vigente_de` ≤ fim do trecho. */
  metas: readonly LinhaMetaSetor[];
  /** `calendario_mes.dias_uteis` do mês de hoje; `null` = sem linha (vale seg–sex). */
  diasUteis: number | null;
  medidas: readonly MedidaHistorico[];
};

export type EntradaDesempenho = {
  periodo: PeriodoComGrade;
  hoje: string;
  /** Históricos de `trechoDeLeitura(hoje)`, sem medida. */
  historicos: Readonly<Record<SetorId, HistoricoDoSetor>>;
  extras: ExtrasDoDesempenho;
  config: ConfigDoDesempenho;
  /** Trecho livre (Exportar, SCRUM-81): substitui o do período. `hoje` deve ser o dia seguinte a `ate` (ou o hoje real). */
  trecho?: { de: string; ate: string };
};

// ---------------------------------------------------------------------------
// Saída
// ---------------------------------------------------------------------------

export type NumerosDoPeriodo = {
  placas: number;
  areaM2: number;
  m2PorPlaca: number | null;
  perdas: number;
  /** %, 2 casas (5,34). */
  perdasPct: number | null;
  produtivoMin: number;
  paradoMin: number;
  /** produtivo ÷ (produtivo + parado), %, 1 casa. */
  produtivoPct: number | null;
};

export type NumerosDaMedida = {
  medida: number;
  /** Montadas + embaladas da medida. */
  placasBoas: number;
  areaM2: number;
  perdas: number;
  /** perdas ÷ (boas + perdas), %, 1 casa. */
  perdasPct: number | null;
  /** boas da medida ÷ montadas + embaladas do período, % inteiro. */
  participacaoPct: number | null;
  /** Montadas + embaladas de todas as medidas (o "das 3.136 placas"). */
  totalBoas: number;
};

export type MetaDoMes = {
  setorId: SetorId;
  feito: number;
  metaMes: number;
  pct: number | null;
  /** Meta do dia vigente ontem. */
  metaDia: number;
  diasComProducao: number;
  /** Arredondado (301). */
  fazDia: number | null;
  precisaDia: number | null;
  fechaEm: number;
  /** Projeção ≥ meta do mês: "à frente" (verde e seta); senão "atrás" (âmbar). */
  aFrente: boolean;
  projecaoPct: number | null;
};

export type MetasDoMes = {
  mes: string;
  diasUteis: number;
  decorridos: number;
  restantes: number;
  /** % 1 casa (28,6). */
  esperadoPct: number | null;
  /** Meta do mês quando os três setores têm a mesma (a legenda "5.670 por setor"); senão `null`. */
  metaIgual: number | null;
  setores: MetaDoMes[];
};

export type DiaDaSerie = {
  dia: string;
  semana: string;
  /** Montadas + embaladas. */
  valor: number;
  areaM2: number;
  /** Perdas do dia (Injetora + Teste) ÷ (placas dos 3 setores + perdas), %, 1 casa. */
  perdasPct: number | null;
  /** Sobre o dia anterior da série, % inteiro; `null` no primeiro. */
  variacao: number | null;
  meta: number;
  naMeta: boolean;
};

export type SerieDoPeriodo = {
  dias: DiaDaSerie[];
  total: number;
  /** total ÷ dias, sem arredondar. */
  media: number | null;
  /** Meta do dia do gráfico do último dia (a linha "meta 540"). */
  meta: number;
  naMeta: number;
};

export type LinhaComposicaoMedida = { medida: number; placas: number; perdas: number; taxa: number | null };
export type LinhaComposicaoOperadora = { nome: string; montadas: number; pct: number | null };
export type LinhaComposicaoSetor = { setorId: SetorId; valor: number; areaM2: number };

export type ComposicaoDoPeriodo = {
  medidas: LinhaComposicaoMedida[];
  totalMedidas: number;
  operadoras: LinhaComposicaoOperadora[];
  totalMontadas: number;
  setores: LinhaComposicaoSetor[];
  areaTotal: number;
};

export type ParadaPorMotivo = { id: string; nome: string; cor: string | null; minutos: number };

export type EficienciaDoPeriodo = {
  boasInj: number;
  perdasInj: number;
  eficienciaInj: number | null;
  aprovadas: number;
  reprovadas: number;
  aprovacao: number | null;
  produtivoMin: number;
  paradoMin: number;
  produtivoPct: number | null;
  caninho: number;
  cabecote: number;
  placasPorPacote: number | null;
  pacotes: GrupoPacote[];
  /** As três maiores categorias e "outros" (o resto do tempo parado). Soma = `paradoMin`. */
  paradas: ParadaPorMotivo[];
  ciclos: number;
  placasPorHora: number | null;
};

export type OrigemDaCelula = "tablet" | "rh";

export type CelulaDoDesempenho = {
  setorId: SetorId;
  dia: string;
  valor: number;
  meta: number;
  pctMeta: number | null;
  origem: OrigemDaCelula;
  /** Etiquetas (`Tablet Injetora`, `Lançado pela Administração`). */
  origens: string[];
  medidas: number[];
  fechadoComZero: boolean;
  paraRevisar: boolean;
};

export type Desempenho = {
  periodo: PeriodoComGrade;
  hoje: string;
  de: string;
  ate: string;
  /** Dias do período com produção (ou fechados com zero) em algum setor, do mais antigo ao mais recente. */
  dias: string[];
  semDados: boolean;
  titulo: string;
  selo: string;
  medidasAtivas: number[];
  operadoras: string[];
  origens: string[];
  numeros: NumerosDoPeriodo;
  porMedida: NumerosDaMedida[];
  metas: MetasDoMes;
  serie: SerieDoPeriodo;
  composicao: ComposicaoDoPeriodo;
  eficiencia: EficienciaDoPeriodo;
  /** Por `${setor}:${dia}`; sem chave = sem dados. */
  celulas: Record<string, CelulaDoDesempenho>;
};

// ---------------------------------------------------------------------------
// Contas
// ---------------------------------------------------------------------------

const pct1 = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 1000) / 10 : null);
const pct2 = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 10000) / 100 : null);
const pct0 = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 100) : null);
const arred2 = (n: number) => Math.round(n * 100) / 100;
const soma = <T>(itens: readonly T[], f: (x: T) => number) => itens.reduce((s, x) => s + f(x), 0);

/** Perdas do dia num setor: perdidas da Injetora, defeitos do Teste. */
const perdasDoDia = (d: DiaDoHistorico) => (d.injetora?.doDia.perdidas ?? 0) + (d.teste?.doDia.defeitos ?? 0);

export const ETIQUETA_ADMINISTRACAO = "Lançado pela Administração";
const ETIQUETA_RH_HISTORICO = "Lançado pelo RH";

/** As etiquetas do histórico com o nome do Desempenho ("Lançado pela Administração"). */
export const etiquetasDoDesempenho = (origens: readonly string[]) =>
  origens.map((o) => (o === ETIQUETA_RH_HISTORICO ? ETIQUETA_ADMINISTRACAO : o));

/** Escudo quando houver lançamento ou correção da Administração; senão tablet. */
export const origemDaCelula = (origens: readonly string[]): OrigemDaCelula =>
  origens.some((o) => o === ETIQUETA_RH_HISTORICO || o === ETIQUETA_ADMINISTRACAO) ? "rh" : "tablet";

const OUTROS = "outros";

/** As três maiores categorias de parada e `outros` com o resto do tempo parado (soma = parado). */
export function paradasPorMotivo(pausas: readonly PausaDoPeriodo[], paradoMin: number): ParadaPorMotivo[] {
  const grupos = new Map<string, ParadaPorMotivo>();
  for (const p of pausas) {
    const id = p.categoriaId ?? "sem_motivo";
    const g = grupos.get(id) ?? { id, nome: p.categoria ?? "Sem motivo", cor: p.cor, minutos: 0 };
    g.minutos += p.minutos;
    grupos.set(id, g);
  }
  const ordem = [...grupos.values()].filter((g) => g.minutos > 0).toSorted((a, b) => b.minutos - a.minutos || a.nome.localeCompare(b.nome));
  const maiores = ordem.slice(0, 3);
  const resto = Math.max(0, paradoMin - soma(maiores, (g) => g.minutos));
  return resto > 0 || ordem.length > 3 ? [...maiores, { id: OUTROS, nome: "outros", cor: null, minutos: resto }] : maiores;
}

export function montarDesempenho(e: EntradaDesempenho): Desempenho {
  const { periodo, hoje, historicos, extras, config } = e;
  const { de, ate } = e.trecho ?? trechoDoPeriodo(periodo, hoje);
  const dentro = (dia: string) => dia >= de && dia <= ate && dia < hoje;
  const diasDe = (s: SetorId) => historicos[s].dias.filter((d) => dentro(d.dia)).toSorted((a, b) => a.dia.localeCompare(b.dia));
  const porSetor = { inj: diasDe("inj"), mon: diasDe("mon"), tes: diasDe("tes") } as const;
  const todos = [...porSetor.inj, ...porSetor.mon, ...porSetor.tes];
  const dias = [...new Set(todos.map((d) => d.dia))].toSorted();
  const doDia = (s: SetorId, dia: string) => porSetor[s].find((d) => d.dia === dia) ?? null;
  const medidasAtivas = historicos.inj.medidasAtivas.length
    ? historicos.inj.medidasAtivas
    : config.medidas.filter((m) => m.ativa).toSorted((a, b) => a.ordem - b.ordem).map((m) => Number(m.comprimentoM));
  const area = (m: number) => Number(config.medidas.find((x) => Number(x.comprimentoM) === m)?.areaM2 ?? m / 2);

  // Números do período.
  const placas = soma(todos, (d) => d.valorDoDia);
  const areaM2 = arred2(soma(todos, (d) => d.areaM2));
  const perdas = soma(todos, perdasDoDia);
  const comHorario = todos.filter((d) => d.produtivoMin !== null && !d.semHorario);
  const produtivoMin = soma(comHorario, (d) => d.produtivoMin ?? 0);
  // Tempo parado pela conta única das pausas (`resumoPausas`, SCRUM-77): o mesmo número de RH · Pausas.
  const pausasNoPeriodo = extras.pausas.filter((p) => dentro(p.dia));
  const paradoMin = resumoPausas(
    pausasNoPeriodo.map((p) => ({ dia: p.dia, inicio: p.inicio, fim: p.fim, categoriaId: p.categoriaId, planejada: false, avisoEm: null })),
    { agora: new Date(`${hoje}T00:00:00-03:00`) },
  ).tempoParadoMin;
  const numeros: NumerosDoPeriodo = {
    placas,
    areaM2,
    m2PorPlaca: placas > 0 ? Math.round((areaM2 / placas) * 100) / 100 : null,
    perdas,
    perdasPct: pct2(perdas, placas + perdas),
    produtivoMin,
    paradoMin,
    produtivoPct: pct1(produtivoMin, produtivoMin + paradoMin),
  };

  // Por medida (Montagem + Teste; perdas da Injetora e do Teste).
  const boasDaMedida = (m: number) =>
    soma(porSetor.mon, (d) => soma(d.montagem?.porMedida.filter((x) => x.medida === m) ?? [], (x) => x.montadas)) +
    soma(porSetor.tes, (d) => soma(d.teste?.porMedida.filter((x) => x.medida === m) ?? [], (x) => x.embaladas));
  const perdasDaMedida = (m: number) =>
    soma(porSetor.inj, (d) => soma(d.injetora?.porMedida.filter((x) => x.medida === m) ?? [], (x) => x.perdidas)) +
    soma(porSetor.tes, (d) => soma(d.teste?.porMedida.filter((x) => x.medida === m) ?? [], (x) => x.defeitos));
  const totalBoas = soma(porSetor.mon, (d) => d.valorDoDia) + soma(porSetor.tes, (d) => d.valorDoDia);
  const porMedida: NumerosDaMedida[] = medidasAtivas.map((m) => {
    const b = boasDaMedida(m);
    const p = perdasDaMedida(m);
    return {
      medida: m,
      placasBoas: b,
      areaM2: arred2(b * area(m)),
      perdas: p,
      perdasPct: pct1(p, b + p),
      participacaoPct: pct0(b, totalBoas),
      totalBoas,
    };
  });

  // Metas do mês (o mês de hoje, até ontem).
  const ano = Number(hoje.slice(0, 4));
  const mes = Number(hoje.slice(5, 7));
  const diasUteis = config.diasUteis ?? diasUteisDoMes(ano, mes);
  const decorridos = Math.min(diasUteis, diasUteisDecorridos(ano, mes, hoje));
  const restantes = diasUteisRestantes(diasUteis, decorridos);
  const doMes = trechoDoPeriodo("mes", hoje);
  const ontem = somarDias(hoje, -1);
  const segASex = diasEntre(`${hoje.slice(0, 7)}-01`, somarDias(`${hoje.slice(0, 7)}-01`, 40))
    .filter((d) => d.slice(0, 7) === hoje.slice(0, 7))
    .filter((d) => !["sábado", "domingo"].includes(diaDaSemana(d)));
  const metasSetores: MetaDoMes[] = SETORES.map((s) => {
    const diasMes = historicos[s].dias.filter((d) => d.dia >= doMes.de && d.dia <= doMes.ate && d.dia < hoje);
    const feito = soma(diasMes, (d) => d.valorDoDia);
    const diasComProducao = diasMes.filter((d) => d.valorDoDia > 0).length;
    const media = segASex.length ? soma(segASex, (d) => metaVigente(config.metas, s, d)) / segASex.length : 0;
    const metaMes = Math.round(media * diasUteis);
    const faz = fazPorDia(feito, diasComProducao);
    const fechaEm = projecao(feito, faz, restantes);
    return {
      setorId: s,
      feito,
      metaMes,
      pct: pctMeta(feito, metaMes),
      metaDia: metaVigente(config.metas, s, ontem),
      diasComProducao,
      fazDia: faz === null ? null : Math.round(faz),
      precisaDia: precisaPorDia(metaMes, feito, restantes),
      fechaEm,
      aFrente: "aFrente" in aFrente(fechaEm, metaMes),
      projecaoPct: metaMes > 0 ? (fechaEm / metaMes) * 100 : null,
    };
  });
  const metas: MetasDoMes = {
    mes: hoje.slice(0, 7),
    diasUteis,
    decorridos,
    restantes,
    esperadoPct: esperado(decorridos, diasUteis),
    metaIgual: new Set(metasSetores.map((m) => m.metaMes)).size === 1 ? metasSetores[0].metaMes : null,
    setores: metasSetores,
  };

  // Série por dia.
  const serieDias: DiaDaSerie[] = [];
  for (const dia of dias) {
    const mon = doDia("mon", dia);
    const tes = doDia("tes", dia);
    const inj = doDia("inj", dia);
    const valor = (mon?.valorDoDia ?? 0) + (tes?.valorDoDia ?? 0);
    const todasDoDia = (inj?.valorDoDia ?? 0) + valor;
    const perdasDia = (inj ? perdasDoDia(inj) : 0) + (tes ? perdasDoDia(tes) : 0);
    const anterior = serieDias.at(-1);
    const meta = metaDoDiaGrafico(metaVigente(config.metas, "mon", dia), metaVigente(config.metas, "tes", dia));
    serieDias.push({
      dia,
      semana: semanaCurta(dia),
      valor,
      areaM2: arred2((mon?.areaM2 ?? 0) + (tes?.areaM2 ?? 0)),
      perdasPct: pct1(perdasDia, todasDoDia + perdasDia),
      variacao: anterior && anterior.valor > 0 ? Math.round(((valor - anterior.valor) / anterior.valor) * 100) : null,
      meta,
      naMeta: valor >= meta,
    });
  }
  const totalSerie = soma(serieDias, (d) => d.valor);
  const serie: SerieDoPeriodo = {
    dias: serieDias,
    total: totalSerie,
    media: serieDias.length ? totalSerie / serieDias.length : null,
    meta:
      serieDias.at(-1)?.meta ??
      metaDoDiaGrafico(metaVigente(config.metas, "mon", ontem), metaVigente(config.metas, "tes", ontem)),
    naMeta: serieDias.filter((d) => d.naMeta).length,
  };

  // Composição.
  const linhasMedida = porMedida
    .map((m) => ({ medida: m.medida, placas: m.placasBoas, perdas: m.perdas, taxa: m.perdasPct }))
    .toSorted((a, b) => b.placas - a.placas || a.medida - b.medida);
  const totalMontadas = soma(porSetor.mon, (d) => d.valorDoDia);
  const porOperadora = new Map<string, number>();
  for (const d of porSetor.mon) {
    for (const o of d.montagem?.porOperadora ?? []) porOperadora.set(o.nome, (porOperadora.get(o.nome) ?? 0) + o.total);
  }
  const operadoras = [...porOperadora]
    .map(([nome, montadas]) => ({ nome, montadas, pct: pct0(montadas, totalMontadas) }))
    .toSorted((a, b) => b.montadas - a.montadas || a.nome.localeCompare(b.nome));
  const composicao: ComposicaoDoPeriodo = {
    medidas: linhasMedida,
    totalMedidas: totalBoas,
    operadoras,
    totalMontadas,
    setores: SETORES.map((s) => ({
      setorId: s,
      valor: soma(porSetor[s], (d) => d.valorDoDia),
      areaM2: arred2(soma(porSetor[s], (d) => d.areaM2)),
    })),
    areaTotal: areaM2,
  };

  // Eficiência e tempo.
  const boasInj = soma(porSetor.inj, (d) => d.injetora?.doDia.boas ?? 0);
  const perdasInj = soma(porSetor.inj, (d) => d.injetora?.doDia.perdidas ?? 0);
  const aprovadas = soma(porSetor.tes, (d) => d.teste?.doDia.embaladas ?? 0);
  const reprovadas = soma(porSetor.tes, (d) => d.teste?.doDia.defeitos ?? 0);
  const pacotesNoPeriodo = extras.pacotes.filter((p) => dentro(p.dia));
  const distribuicao = distribuicaoPorTamanho(pacotesNoPeriodo);
  const eficienciaDoPeriodo: EficienciaDoPeriodo = {
    boasInj,
    perdasInj,
    eficienciaInj: eficiencia({ inj_boa2: boasInj, inj_perda_cab_meio: perdasInj }),
    aprovadas,
    reprovadas,
    aprovacao: aprovacao(aprovadas, reprovadas),
    produtivoMin,
    paradoMin,
    produtivoPct: numeros.produtivoPct,
    caninho: soma(porSetor.tes, (d) => d.teste?.doDia.caninho ?? 0),
    cabecote: soma(porSetor.tes, (d) => d.teste?.doDia.cabecote ?? 0),
    placasPorPacote: placasPorPacote(aprovadas, soma(pacotesNoPeriodo, (p) => p.pacotes)),
    pacotes: distribuicao.grupos,
    paradas: paradasPorMotivo(pausasNoPeriodo, paradoMin),
    ciclos: soma(porSetor.inj, (d) => d.injetora?.doDia.ciclos ?? 0),
    placasPorHora: ritmo(placas, produtivoMin),
  };

  // Matriz.
  const celulas: Record<string, CelulaDoDesempenho> = {};
  for (const s of SETORES) {
    for (const d of porSetor[s]) {
      const origens = etiquetasDoDesempenho(d.origens);
      celulas[`${s}:${d.dia}`] = {
        setorId: s,
        dia: d.dia,
        valor: d.valorDoDia,
        meta: d.meta,
        pctMeta: d.pctMeta,
        origem: origemDaCelula(origens),
        origens,
        medidas: d.medidas,
        fechadoComZero: d.fechadoComZero,
        paraRevisar: d.paraRevisar,
      };
    }
  }
  const etiquetas = [...new Set(Object.values(celulas).flatMap((c) => c.origens))];
  const origens = [
    ...etiquetas.filter((o) => o !== ETIQUETA_ADMINISTRACAO).toSorted((a, b) => a.localeCompare(b)),
    ...(etiquetas.includes(ETIQUETA_ADMINISTRACAO) ? [ETIQUETA_ADMINISTRACAO] : []),
  ];

  return {
    periodo,
    hoje,
    de,
    ate,
    dias,
    semDados: dias.length === 0,
    titulo: tituloDoDesempenho(periodo, hoje),
    selo: seloDoDesempenho(periodo, de, ate, dias),
    medidasAtivas,
    operadoras: operadoras.map((o) => o.nome),
    origens,
    numeros,
    porMedida,
    metas,
    serie,
    composicao,
    eficiencia: eficienciaDoPeriodo,
    celulas,
  };
}

// ---------------------------------------------------------------------------
// Registro de um setor num dia (SCRUM-73)
// ---------------------------------------------------------------------------

export const ROTULO_PERDA: Partial<Record<TipoRegistro, string>> = {
  inj_perda_can_total: "Caninho total",
  inj_perda_cab_meio: "Cabeçote meio",
  inj_perda_cab_total: "Cabeçote total",
  inj_perda_can_meio: "Caninho meio",
};
export const TIPOS_PERDA_INJ = ["inj_perda_can_total", "inj_perda_cab_meio", "inj_perda_cab_total", "inj_perda_can_meio"] as const;
export type TipoPerdaInj = (typeof TIPOS_PERDA_INJ)[number];

/** Linha da Montagem por operadora e medida (para o formulário de correção). */
export type LinhaOperadoraDoDia = { operadoraId: string | null; nome: string | null; medidaId: number; placas: number };

export type CorrecaoLida = {
  id: string;
  tipo: "correcao" | "lancamento";
  usuario: string;
  criadoEm: string;
  motivo: string;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown> | null;
};

export type EntradaRegistro = {
  setorId: SetorId;
  dia: string;
  /** Histórico só deste dia (`historicoDoSetor(setor, dia, dia)`). */
  historico: HistoricoDoSetor;
  extras: Pick<ExtrasDoDesempenho, "pacotes" | "perdasInj">;
  operadoras: readonly LinhaOperadoraDoDia[];
  correcoes: readonly CorrecaoLida[];
  medidas: readonly MedidaHistorico[];
  metas: readonly LinhaMetaSetor[];
};

/** Totais que o formulário de correção mostra e devolve, por medida (id do cadastro). */
export type TotaisDoRegistro = {
  inj: { medidaId: number; boas: number; vazios: number; perdas: Record<TipoPerdaInj, number> }[];
  mon: { medidaId: number; operadoraId: string | null; nome: string | null; placas: number }[];
  tes: { medidaId: number; pacotes: number; embaladas: number; placasPorPacote: number; caninho: number; cabecote: number }[];
  /** `jornada.operadoras_informadas` (Montagem sem divisão). */
  operadoras: number | null;
};

export type RegistroDoDia = {
  setorId: SetorId;
  dia: string;
  semana: string;
  chave: string;
  semDados: boolean;
  inicio: string | null;
  termino: string | null;
  produtivoMin: number | null;
  paradoMin: number | null;
  semHorario: boolean;
  fechadoComZero: boolean;
  paraRevisar: boolean;
  medidas: number[];
  origens: string[];
  origem: OrigemDaCelula;
  valor: number;
  meta: number;
  pctMeta: number | null;
  injetora: {
    boas: number;
    perdidas: number;
    porTipo: { tipo: TipoPerdaInj; rotulo: string; quantidade: number }[];
    porMedida: { medida: number; boas: number; perdidas: number }[];
    ciclos: number;
    vazios: number;
    ciclosPerdidos: number;
    areaM2: number;
    eficiencia: number | null;
    taxaErro: number | null;
    placasPorHora: number | null;
    ciclosPorHora: number | null;
    tempoPorPlaca: number | null;
    tempoPorCiclo: number | null;
  } | null;
  montagem: {
    porOperadora: { nome: string; total: number }[];
    areaM2: number;
    ritmo: number | null;
    operadoras: number | null;
  } | null;
  teste: {
    testadas: number;
    embaladas: number;
    defeitos: number;
    perdaPct: number | null;
    pacotes: number;
    placasPorPacote: number | null;
    ritmo: number | null;
    caninho: number;
    cabecote: number;
    areaM2: number;
    distribuicao: GrupoPacote[];
  } | null;
  correcoes: CorrecaoLida[];
  totais: TotaisDoRegistro;
  /** Medidas ativas do cadastro (id e metros), para o formulário. */
  medidasDoCadastro: { id: number; metros: number }[];
};

export function montarRegistro(e: EntradaRegistro): RegistroDoDia {
  const d = e.historico.dias.find((x) => x.dia === e.dia) ?? null;
  const ativas = e.medidas.filter((m) => m.ativa).toSorted((a, b) => a.ordem - b.ordem);
  const idDe = (metros: number) => e.medidas.find((m) => Number(m.comprimentoM) === metros)?.id ?? null;
  const tempoAtivo = d && !d.semHorario ? d.produtivoMin : null;
  const origens = etiquetasDoDesempenho(d?.origens ?? []);
  const meta = d?.meta ?? metaVigente(e.metas, e.setorId, e.dia);
  const perdasDoDiaInj = e.extras.perdasInj.filter((p) => p.dia === e.dia);
  const pacotesDoDia = e.extras.pacotes.filter((p) => p.dia === e.dia);

  let injetora: RegistroDoDia["injetora"] = null;
  if (d?.injetora) {
    const x = d.injetora.doDia;
    const contagem = { inj_boa2: x.boas, inj_vazio: x.vazios, inj_perda_cab_meio: x.perdidas };
    const minutos = tempoAtivo ?? 0;
    injetora = {
      boas: x.boas,
      perdidas: x.perdidas,
      porTipo: TIPOS_PERDA_INJ.map((t) => ({
        tipo: t,
        rotulo: ROTULO_PERDA[t]!,
        quantidade: soma(perdasDoDiaInj.filter((p) => p.tipo === t), (p) => p.quantidade),
      })).filter((p) => p.quantidade !== 0).toSorted((a, b) => b.quantidade - a.quantidade),
      porMedida: d.injetora.porMedida.map((p) => ({ medida: p.medida, boas: p.boas, perdidas: p.perdidas })),
      ciclos: x.ciclos,
      vazios: ciclosVazios({ inj_vazio: x.vazios }),
      ciclosPerdidos: ciclosPerdidos({ inj_perda_cab_meio: x.perdidas }),
      areaM2: x.areaM2,
      eficiencia: x.eficiencia,
      taxaErro: pct1(x.perdidas, x.boas + x.perdidas),
      placasPorHora: tempoAtivo === null ? null : placasPorHora(contagem, minutos),
      // Ciclos por hora e tempo por ciclo sobre os ciclos copiados no toque (não recalculados).
      ciclosPorHora: tempoAtivo === null ? null : ciclosPorHora({ inj_vazio: x.ciclos }, minutos),
      tempoPorPlaca: tempoAtivo === null ? null : tempoPorPlaca(contagem, minutos),
      tempoPorCiclo: tempoAtivo === null ? null : tempoPorCiclo({ inj_vazio: x.ciclos }, minutos),
    };
  }

  let montagem: RegistroDoDia["montagem"] = null;
  if (d?.montagem) {
    montagem = {
      porOperadora: d.montagem.porOperadora.map((o) => ({ nome: o.nome, total: o.total })),
      areaM2: d.montagem.doDia.areaM2,
      ritmo: d.ritmo,
      operadoras: d.montagem.doDia.operadoras,
    };
  }

  let teste: RegistroDoDia["teste"] = null;
  if (d?.teste) {
    const x = d.teste.doDia;
    teste = {
      testadas: x.testadas,
      embaladas: x.embaladas,
      defeitos: x.defeitos,
      perdaPct: x.perdaPct,
      pacotes: x.pacotes,
      placasPorPacote: placasPorPacote(x.embaladas, x.pacotes),
      ritmo: d.ritmo,
      caninho: x.caninho,
      cabecote: x.cabecote,
      areaM2: x.areaM2,
      distribuicao: distribuicaoPorTamanho(pacotesDoDia).grupos,
    };
  }

  // Totais por medida para o formulário (todas as medidas ativas, com zero onde não houve nada).
  const porMedidaInj = new Map((d?.injetora?.porMedida ?? []).map((p) => [idDe(p.medida), p]));
  const porMedidaTes = new Map((d?.teste?.porMedida ?? []).map((p) => [idDe(p.medida), p]));
  const totais: TotaisDoRegistro = {
    inj: ativas.map((m) => {
      const p = porMedidaInj.get(m.id);
      const perdas = Object.fromEntries(
        TIPOS_PERDA_INJ.map((t) => [t, soma(perdasDoDiaInj.filter((x) => x.tipo === t && x.medidaId === m.id), (x) => x.quantidade)]),
      ) as Record<TipoPerdaInj, number>;
      return { medidaId: m.id, boas: p?.boas ?? 0, vazios: p?.vazios ?? 0, perdas };
    }),
    mon: e.operadoras.length
      ? e.operadoras.map((o) => ({ ...o }))
      : ativas.map((m) => ({
          medidaId: m.id,
          operadoraId: null,
          nome: null,
          placas: d?.montagem?.porMedida.find((x) => idDe(x.medida) === m.id)?.montadas ?? 0,
        })),
    tes: ativas.map((m) => {
      const p = porMedidaTes.get(m.id);
      return {
        medidaId: m.id,
        pacotes: p?.pacotes ?? 0,
        embaladas: p?.embaladas ?? 0,
        placasPorPacote: p && p.pacotes > 0 ? Math.round(p.embaladas / p.pacotes) : 10,
        caninho: p?.caninho ?? 0,
        cabecote: p?.cabecote ?? 0,
      };
    }),
    operadoras: d?.montagem?.doDia.operadoras ?? null,
  };

  return {
    setorId: e.setorId,
    dia: e.dia,
    semana: diaDaSemana(e.dia),
    chave: chaveDoRegistro(e.setorId, e.dia),
    semDados: d === null,
    inicio: d?.inicio ?? null,
    termino: d?.termino ?? null,
    produtivoMin: d?.produtivoMin ?? null,
    paradoMin: d?.paradoMin ?? null,
    semHorario: d?.semHorario ?? false,
    fechadoComZero: d?.fechadoComZero ?? false,
    paraRevisar: d?.paraRevisar ?? false,
    medidas: d?.medidas ?? [],
    origens,
    origem: origemDaCelula(origens),
    valor: d?.valorDoDia ?? 0,
    meta,
    pctMeta: d ? d.pctMeta : null,
    injetora,
    montagem,
    teste,
    correcoes: [...e.correcoes].toSorted((a, b) => b.criadoEm.localeCompare(a.criadoEm)),
    totais,
    medidasDoCadastro: ativas.map((m) => ({ id: m.id, metros: Number(m.comprimentoM) })),
  };
}
