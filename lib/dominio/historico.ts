// Histórico de um setor por dia (SCRUM-62): regras puras, sem banco, `next/*`, relógio ou API de navegador.
// Recebe as linhas já lidas (`DadosDoHistorico`, formato das views e tabelas, instantes em ISO) e monta os dias e o
// resumo do período. A mesma função serve a tela, o CSV e, depois, o Desempenho do RH (SCRUM-69).
//
// Regras (decisões do card):
// - Só entra dia com produção (alguma linha com quantidade ≠ 0) ou fechado com zero. Dia sem registro não vira linha.
// - Com uma medida escolhida, a produção do dia e do resumo é só daquela medida; tempos, meta e ritmo continuam do
//   dia inteiro, e os tempos do resumo voltam nulos ("—" na tela).
// - T. parado = pausas não planejadas; T. produtivo = duração − refeição − parado (`temposDoDia`).
import { eficiencia } from "./injetora";
import { faltam, type LinhaMetaSetor, metaVigente, pctBarra, pctMeta, ritmo } from "./metas";
import { temposDoDia } from "./pausas";
import { TIPOS_QUE_CONTAM, type TipoRegistro, valorDoSetor } from "./producao";
import type { SetorId } from "./tablets";
import { perdaTeste, testadas } from "./teste";

// ---------------------------------------------------------------------------
// Período, medida e arquivo
// ---------------------------------------------------------------------------

export type Periodo = "hoje" | "7d" | "30d" | "mes";
export const PERIODOS: readonly Periodo[] = ["hoje", "7d", "30d", "mes"];
export const PERIODO_PADRAO: Periodo = "7d";

/** Período da URL; inválido ou ausente = `7d`. */
export function lerPeriodo(valor: string | null | undefined): Periodo {
  return (PERIODOS as readonly string[]).includes(valor ?? "") ? (valor as Periodo) : PERIODO_PADRAO;
}

/** Medida da URL em metros: `3m` ou `3` → 3; `todas`, vazio ou inválido → `null` (todas). */
export function lerMedida(valor: string | null | undefined): number | null {
  const achado = (valor ?? "").trim().toLowerCase().match(/^(\d{1,2})m?$/);
  if (!achado) return null;
  const n = Number(achado[1]);
  return n > 0 ? n : null;
}

/** `null` → `todas`; 3 → `3m` (URL e nome do arquivo). */
export function textoDaMedida(medida: number | null): string {
  return medida === null ? "todas" : `${medida}m`;
}

/** `AAAA-MM-DD` + n dias (n pode ser negativo). */
export function somarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * Datas do período, com o dia de hoje: `hoje` = só hoje; `7d` e `30d` = dias corridos terminando hoje;
 * `mes` = do dia 1 do mês até hoje.
 */
export function resolverPeriodo(periodo: Periodo, hoje: string): { de: string; ate: string } {
  switch (periodo) {
    case "hoje":
      return { de: hoje, ate: hoje };
    case "7d":
      return { de: somarDias(hoje, -6), ate: hoje };
    case "30d":
      return { de: somarDias(hoje, -29), ate: hoje };
    case "mes":
      return { de: `${hoje.slice(0, 7)}-01`, ate: hoje };
  }
}

/** Todos os dias de `de` a `ate`, inclusive, em ordem. */
export function diasEntre(de: string, ate: string): string[] {
  const dias: string[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) dias.push(d);
  return dias;
}

const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
] as const;

/** Título do cabeçalho. `nomeDoMes`: "Este mês" vira o nome do mês (Teste & Embalagem). */
export function tituloDoPeriodo(periodo: Periodo, hoje: string, nomeDoMes = false): string {
  switch (periodo) {
    case "hoje":
      return "Hoje";
    case "7d":
      return "Últimos 7 dias";
    case "30d":
      return "Últimos 30 dias";
    case "mes":
      return nomeDoMes ? MESES[Number(hoje.slice(5, 7)) - 1] : "Este mês";
  }
}

/** Nome do setor no arquivo e na rota (`/api/historico/<nome>/csv`). */
export const NOME_DO_SETOR_NO_ARQUIVO: Record<SetorId, string> = { inj: "injetora", mon: "montagem", tes: "teste" };

export function setorDoNomeNoArquivo(nome: string): SetorId | null {
  const achado = (Object.entries(NOME_DO_SETOR_NO_ARQUIVO) as [SetorId, string][]).find(([, n]) => n === nome);
  return achado?.[0] ?? null;
}

/** `historico-injetora_7d_todas.csv`. */
export function nomeDoArquivo(setor: SetorId, periodo: Periodo, medida: number | null): string {
  return `historico-${NOME_DO_SETOR_NO_ARQUIVO[setor]}_${periodo}_${textoDaMedida(medida)}.csv`;
}

const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;

/** `2026-11-09` → `segunda`. */
export function diaDaSemana(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  return SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
}

// ---------------------------------------------------------------------------
// Entrada (as linhas lidas)
// ---------------------------------------------------------------------------

export type OrigemRegistro = "tablet" | "esp32" | "rh";

/** Linha de `v_producao_dia`. */
export type LinhaProducaoHistorico = {
  dia: string;
  medidaId: number;
  tipo: TipoRegistro;
  quantidade: number;
  placas: number;
  ciclos: number;
  primeiroEm: string;
  ultimoEm: string;
};

/** Linha de `jornada` (com o nome do tablet que fechou). */
export type JornadaHistorico = {
  dia: string;
  abertaEm: string | null;
  fechadaEm: string | null;
  fechadaComZero: boolean;
  revisadaEm: string | null;
  origem: OrigemRegistro;
  semHorario: boolean;
  operadorasInformadas: number | null;
  tabletNome: string | null;
};

export type PausaHistorico = { dia: string; inicio: string; fim: string | null; planejada: boolean };

/** Origens distintas dos registros do dia (`registro_producao.origem` + nome do tablet). */
export type OrigemHistorico = { dia: string; origem: OrigemRegistro; tabletNome: string | null };

/** Linha de `v_montagem_dia` com o nome da operadora e o número da mesa. */
export type LinhaMontagemHistorico = {
  dia: string;
  operadoraId: string | null;
  operadoraNome: string | null;
  mesaNumero: number | null;
  medidaId: number;
  placas: number;
};

/** Um lote/pacote do dia com a soma dos registros por medida e tipo (linha vazia: lote sem registro). */
export type LinhaLoteHistorico = {
  dia: string;
  loteId: string;
  sequencia: number;
  abertoEm: string;
  fechadoEm: string | null;
  motivo: "manual" | "troca_medida" | "fim_do_dia" | "virada_do_dia" | null;
  medidaId: number | null;
  tipo: TipoRegistro | null;
  quantidade: number;
  placas: number;
};

/** O que cada medida teve dentro do lote: `quantidade` e `placas` por tipo. */
export type MedidaDoLote = {
  medidaId: number;
  /** Metros. */
  medida: number;
  porTipo: Partial<Record<TipoRegistro, { quantidade: number; placas: number }>>;
  /** Placas que contam (boas na Injetora, embaladas no Teste). */
  placas: number;
  /** Pacotes (Teste); 0 na Injetora. */
  pacotes: number;
  /** Perdas (Injetora) ou defeitos (Teste). */
  perdas: number;
};

export type LoteDoHistorico = {
  id: string;
  sequencia: number;
  abertoEm: string;
  fechadoEm: string | null;
  motivo: LinhaLoteHistorico["motivo"];
  porMedida: MedidaDoLote[];
  placas: number;
  pacotes: number;
  perdas: number;
};

export type MedidaHistorico = { id: number; comprimentoM: number; areaM2: number; ordem: number; ativa: boolean };

export type DadosDoHistorico = {
  setorId: SetorId;
  de: string;
  ate: string;
  /** Dia de hoje na fábrica (`AAAA-MM-DD`). */
  hoje: string;
  /** Instante da leitura (ISO): fim dos tempos do dia em andamento. */
  agora: string;
  medidas: readonly MedidaHistorico[];
  producao: readonly LinhaProducaoHistorico[];
  jornadas: readonly JornadaHistorico[];
  pausas: readonly PausaHistorico[];
  origens: readonly OrigemHistorico[];
  /**
   * Dias com correção ou lançamento da Administração (`correcao_registro`), mesmo sem linha nova em
   * `registro_producao` (correção só de horário ou de operadoras): o dia ganha a origem `Lançado pelo RH`.
   */
  corrigidos?: readonly string[];
  /** Só Montagem; vazio nos outros setores. */
  montagem: readonly LinhaMontagemHistorico[];
  /** Lotes (Injetora) e pacotes (Teste) do trecho, com a soma por medida e tipo; vazio na Montagem. */
  lotes?: readonly LinhaLoteHistorico[];
  /** `meta_setor` do setor com `vigente_de` ≤ `ate`. */
  metas: readonly LinhaMetaSetor[];
};

// ---------------------------------------------------------------------------
// Saída
// ---------------------------------------------------------------------------

export type ProducaoInjetora = {
  boas: number;
  perdidas: number;
  vazios: number;
  ciclos: number;
  areaM2: number;
  /** boas ÷ (boas + perdidas), %, 1 casa; `null` sem nada. */
  eficiencia: number | null;
};

export type ProducaoMontagem = {
  montadas: number;
  areaM2: number;
  /** Operadoras com placa no dia (ou `operadoras_informadas` do lançamento); `null` sem dado. */
  operadoras: number | null;
};

export type ProducaoTeste = {
  testadas: number;
  embaladas: number;
  pacotes: number;
  defeitos: number;
  caninho: number;
  cabecote: number;
  /** defeitos ÷ testadas, %, 1 casa; `null` sem testada. */
  perdaPct: number | null;
  areaM2: number;
};

export type LinhaDaOperadora = { medida: number; mesa: number | null; placas: number };
export type OperadoraDoDia = { nome: string; total: number; linhas: LinhaDaOperadora[] };

export type DiaDoHistorico = {
  dia: string;
  /** `segunda`. */
  semana: string;
  ehHoje: boolean;
  /** Hoje e a jornada não fechou. */
  emAndamento: boolean;
  /** Início do dia (ISO); `null` sem horário ou fechado com zero. */
  inicio: string | null;
  /** Término (ISO); `null` em andamento ou sem nenhum horário. */
  termino: string | null;
  /** `jornada.fechada_em` (ISO), para "fechado 18:00". */
  fechadaEm: string | null;
  produtivoMin: number | null;
  paradoMin: number | null;
  refeicaoMin: number | null;
  /** Valor que conta para a meta, só da medida escolhida (ou do dia todo). */
  valor: number;
  /** Valor do dia todo (barra e % da meta). */
  valorDoDia: number;
  /** Meta vigente no dia. */
  meta: number;
  pctMeta: number | null;
  pctBarra: number | null;
  /** Um dos dois, contra o dia todo. */
  faltam: number | null;
  acima: number | null;
  /** Área das placas que contam, só da medida escolhida (ou do dia todo). */
  areaM2: number;
  /** Medidas (m) com placa que conta no dia, na ordem do cadastro (sempre do dia todo). */
  medidas: number[];
  /** Etiquetas de origem: nome do tablet, `Tablet + botão ESP32`, `Lançado pelo RH`. */
  origens: string[];
  semHorario: boolean;
  fechadoComZero: boolean;
  /** Fechado com zero e ainda não revisado pelo RH. */
  paraRevisar: boolean;
  /** Por hora produtiva, do dia todo: boas (inj), montadas (mon), testadas (tes). `null` sem horário. */
  ritmo: number | null;
  injetora: { filtrado: ProducaoInjetora; doDia: ProducaoInjetora; porMedida: (ProducaoInjetora & { medida: number })[] } | null;
  montagem: {
    filtrado: ProducaoMontagem;
    doDia: ProducaoMontagem;
    /** Só da medida escolhida (ou do dia todo). */
    porOperadora: OperadoraDoDia[];
    /** Montadas e área por medida, do dia todo (inclusive o que não tem operadora, como o lançamento do RH). */
    porMedida: { medida: number; montadas: number; areaM2: number }[];
  } | null;
  teste: { filtrado: ProducaoTeste; doDia: ProducaoTeste; porMedida: (ProducaoTeste & { medida: number })[] } | null;
  /** Lotes (Injetora) ou pacotes (Teste) do dia, na ordem, com o que entrou de cada medida. Vazio na Montagem. */
  lotes: LoteDoHistorico[];
};

export type ResumoDoHistorico = {
  dias: number;
  valor: number;
  /** valor ÷ dias (sem arredondar); `null` sem dia. */
  mediaPorDia: number | null;
  /** Meta vigente no último dia do período. */
  meta: number;
  areaM2: number;
  /** Nulos com medida escolhida ou sem dia com horário. */
  produtivoMin: number | null;
  paradoMin: number | null;
  /** produtivo ÷ dias com horário. */
  mediaProdutivoMin: number | null;
  injetora: ProducaoInjetora | null;
  montagem: {
    /** Σ placas do dia todo ÷ Σ horas produtivas, só dos dias com horário. */
    ritmo: number | null;
    /** Maior dia único de uma operadora (empate: o mais recente). */
    destaque: { nome: string; placas: number; dia: string } | null;
    paraRevisar: number;
  } | null;
  teste: (ProducaoTeste & {
    /** Dia de maior % de perda, só com mais de um dia (empate: o mais recente). */
    pior: { dia: string; perdaPct: number } | null;
  }) | null;
};

export type HistoricoDoSetor = {
  setorId: SetorId;
  de: string;
  ate: string;
  hoje: string;
  /** Medida escolhida (m) ou `null` = todas. */
  medida: number | null;
  /** `medida.id` da medida escolhida (`null` = todas, ou medida fora do cadastro). */
  medidaId: number | null;
  /** Medidas ativas do cadastro (m), para o filtro. */
  medidasAtivas: number[];
  /** Medidas ativas com o id (para a correção do lote acrescentar uma medida). */
  medidasDoCadastro: { id: number; metros: number }[];
  /** Mais recente primeiro. */
  dias: DiaDoHistorico[];
  resumo: ResumoDoHistorico;
};

// ---------------------------------------------------------------------------
// Contas
// ---------------------------------------------------------------------------

const PERDAS_INJ: readonly TipoRegistro[] = [
  "inj_perda_cab_meio",
  "inj_perda_cab_total",
  "inj_perda_can_meio",
  "inj_perda_can_total",
];

const somaQ = (linhas: readonly LinhaProducaoHistorico[], tipos: readonly TipoRegistro[]) =>
  linhas.filter((l) => tipos.includes(l.tipo)).reduce((s, l) => s + l.quantidade, 0);

const somaPlacas = (linhas: readonly LinhaProducaoHistorico[], tipos: readonly TipoRegistro[]) =>
  linhas.filter((l) => tipos.includes(l.tipo)).reduce((s, l) => s + l.placas, 0);

function areaDe(setor: SetorId, linhas: readonly LinhaProducaoHistorico[], area: ReadonlyMap<number, number>) {
  const contam = TIPOS_QUE_CONTAM[setor];
  const total = linhas
    .filter((l) => contam.includes(l.tipo))
    .reduce((s, l) => s + l.placas * (area.get(l.medidaId) ?? 0), 0);
  return Math.round(total * 100) / 100;
}

function producaoInjetora(linhas: readonly LinhaProducaoHistorico[], area: ReadonlyMap<number, number>): ProducaoInjetora {
  const boa2 = somaQ(linhas, ["inj_boa2"]);
  const boa1 = somaQ(linhas, ["inj_boa1"]);
  const perdidas = somaQ(linhas, PERDAS_INJ);
  return {
    boas: boa2 + boa1,
    perdidas,
    vazios: somaQ(linhas, ["inj_vazio"]),
    ciclos: linhas.reduce((s, l) => s + l.ciclos, 0),
    areaM2: areaDe("inj", linhas, area),
    eficiencia: eficiencia({ inj_boa2: boa2, inj_boa1: boa1, inj_perda_cab_meio: perdidas }),
  };
}

function producaoTeste(linhas: readonly LinhaProducaoHistorico[], area: ReadonlyMap<number, number>): ProducaoTeste {
  const embaladas = somaPlacas(linhas, ["tes_pacote"]);
  const caninho = somaQ(linhas, ["tes_defeito_caninho"]);
  const cabecote = somaQ(linhas, ["tes_defeito_cabecote"]);
  const defeitos = caninho + cabecote;
  return {
    testadas: testadas(embaladas, defeitos),
    embaladas,
    pacotes: somaQ(linhas, ["tes_pacote"]),
    defeitos,
    caninho,
    cabecote,
    perdaPct: perdaTeste(embaladas, defeitos),
    areaM2: areaDe("tes", linhas, area),
  };
}

function somarInjetora(itens: readonly ProducaoInjetora[]): ProducaoInjetora {
  const s = (f: (p: ProducaoInjetora) => number) => itens.reduce((t, p) => t + f(p), 0);
  const boas = s((p) => p.boas);
  const perdidas = s((p) => p.perdidas);
  return {
    boas,
    perdidas,
    vazios: s((p) => p.vazios),
    ciclos: s((p) => p.ciclos),
    areaM2: Math.round(s((p) => p.areaM2) * 100) / 100,
    eficiencia: eficiencia({ inj_boa2: boas, inj_perda_cab_meio: perdidas }),
  };
}

function somarTeste(itens: readonly ProducaoTeste[]): ProducaoTeste {
  const s = (f: (p: ProducaoTeste) => number) => itens.reduce((t, p) => t + f(p), 0);
  const embaladas = s((p) => p.embaladas);
  const defeitos = s((p) => p.defeitos);
  return {
    testadas: testadas(embaladas, defeitos),
    embaladas,
    pacotes: s((p) => p.pacotes),
    defeitos,
    caninho: s((p) => p.caninho),
    cabecote: s((p) => p.cabecote),
    perdaPct: perdaTeste(embaladas, defeitos),
    areaM2: Math.round(s((p) => p.areaM2) * 100) / 100,
  };
}

const ETIQUETA_ESP32 = "Tablet + botão ESP32";
const ETIQUETA_RH = "Lançado pelo RH";

/** Uma etiqueta por origem; com botão ESP32 no dia, os tablets viram `Tablet + botão ESP32`. */
export function etiquetasDeOrigem(
  origens: readonly { origem: OrigemRegistro; tabletNome: string | null }[],
): string[] {
  const temEsp32 = origens.some((o) => o.origem === "esp32");
  const etiquetas = new Set<string>();
  if (temEsp32) etiquetas.add(ETIQUETA_ESP32);
  else {
    for (const o of origens.filter((x) => x.origem === "tablet").toSorted((a, b) => (a.tabletNome ?? "").localeCompare(b.tabletNome ?? ""))) {
      etiquetas.add(o.tabletNome ?? "Tablet");
    }
  }
  if (origens.some((o) => o.origem === "rh")) etiquetas.add(ETIQUETA_RH);
  return [...etiquetas];
}

const menor = (v: readonly string[]) => (v.length ? v.reduce((a, b) => (new Date(b) < new Date(a) ? b : a)) : null);
const maior = (v: readonly string[]) => (v.length ? v.reduce((a, b) => (new Date(b) > new Date(a) ? b : a)) : null);

/** Dias e resumo do período. Pura. `medida` em metros (`null` = todas). */
export function montarHistorico(dados: DadosDoHistorico, medida: number | null = null): HistoricoDoSetor {
  const setor = dados.setorId;
  const porId = new Map(dados.medidas.map((m) => [m.id, m]));
  const area = new Map(dados.medidas.map((m) => [m.id, Number(m.areaM2)]));
  const metros = (id: number) => Number(porId.get(id)?.comprimentoM ?? id);
  const ordem = (id: number) => porId.get(id)?.ordem ?? 99;
  const idsDaMedida =
    medida === null ? null : new Set(dados.medidas.filter((m) => Number(m.comprimentoM) === medida).map((m) => m.id));
  const daMedida = <T extends { medidaId: number }>(linhas: readonly T[]) =>
    idsDaMedida ? linhas.filter((l) => idsDaMedida.has(l.medidaId)) : [...linhas];

  const corrigidos = new Set(dados.corrigidos ?? []);
  const candidatos = new Set<string>();
  for (const l of dados.producao) if (l.quantidade !== 0) candidatos.add(l.dia);
  if (medida === null) for (const j of dados.jornadas) if (j.fechadaComZero) candidatos.add(j.dia);

  const dias: DiaDoHistorico[] = [];
  for (const dia of [...candidatos].filter((d) => d >= dados.de && d <= dados.ate).toSorted().toReversed()) {
    const linhas = dados.producao.filter((l) => l.dia === dia);
    const filtradas = daMedida(linhas);
    if (medida !== null && !filtradas.some((l) => l.quantidade !== 0)) continue;
    const j = dados.jornadas.find((x) => x.dia === dia) ?? null;

    const semHorario = j?.semHorario ?? false;
    const fechadoComZero = j?.fechadaComZero ?? false;
    const ehHoje = dia === dados.hoje;
    const emAndamento = ehHoje && !j?.fechadaEm;
    const primeiro = menor(linhas.map((l) => l.primeiroEm));
    const ultimo = maior(linhas.map((l) => l.ultimoEm));
    const inicio = semHorario || (fechadoComZero && linhas.length === 0) ? null : (j?.abertaEm ?? primeiro);
    const termino = emAndamento || semHorario ? null : (j?.fechadaEm ?? ultimo);
    const tempos =
      inicio && (termino || emAndamento)
        ? temposDoDia(
            new Date(inicio),
            new Date(termino ?? dados.agora),
            dados.pausas
              .filter((p) => p.dia === dia)
              .map((p) => ({ inicio: new Date(p.inicio), fim: p.fim ? new Date(p.fim) : null, planejada: p.planejada })),
          )
        : null;

    const bruto = valorDoSetor(setor, linhas);
    const valorDoDia = typeof bruto === "number" ? bruto : 0;
    const brutoFiltrado = valorDoSetor(setor, filtradas);
    const valor = typeof brutoFiltrado === "number" ? brutoFiltrado : 0;
    const meta = metaVigente(dados.metas, setor, dia);
    const conta = faltam(valorDoDia, meta);
    const contam = TIPOS_QUE_CONTAM[setor];
    const medidasDoDia = [...new Set(linhas.filter((l) => contam.includes(l.tipo) && l.placas !== 0).map((l) => l.medidaId))]
      .filter((id) => linhas.filter((l) => l.medidaId === id && contam.includes(l.tipo)).reduce((s, l) => s + l.placas, 0) > 0)
      .toSorted((a, b) => ordem(a) - ordem(b));

    const origensDoDia = dados.origens.filter((o) => o.dia === dia);
    const origens = origensDoDia.length
      ? etiquetasDeOrigem(origensDoDia)
      : j
        ? etiquetasDeOrigem([{ origem: j.origem, tabletNome: j.tabletNome }])
        : [];
    // Correção só de horário ou operadoras não grava linha: a origem da Administração vem do cabeçalho da correção
    // (ou da jornada lançada pelo RH). SCRUM-73 CA5: escudo em toda correção.
    if ((corrigidos.has(dia) || j?.origem === "rh") && !origens.includes(ETIQUETA_RH)) origens.push(ETIQUETA_RH);

    const produtivo = tempos?.ativoMin ?? null;
    const porHora = (q: number) => (semHorario || produtivo === null ? null : ritmo(q, produtivo));

    const idsComRegistro = [...new Set(linhas.filter((l) => l.quantidade !== 0).map((l) => l.medidaId))].toSorted(
      (a, b) => ordem(a) - ordem(b),
    );
    let injetora: DiaDoHistorico["injetora"] = null;
    let montagem: DiaDoHistorico["montagem"] = null;
    let teste: DiaDoHistorico["teste"] = null;
    let ritmoDoDia: number | null = null;

    if (setor === "inj") {
      const doDia = producaoInjetora(linhas, area);
      injetora = {
        filtrado: producaoInjetora(filtradas, area),
        doDia,
        porMedida: idsComRegistro
          .map((id) => ({ medida: metros(id), ...producaoInjetora(linhas.filter((l) => l.medidaId === id), area) }))
          .filter((p) => p.boas !== 0 || p.perdidas !== 0 || p.ciclos !== 0),
      };
      ritmoDoDia = porHora(doDia.boas);
    } else if (setor === "tes") {
      const doDia = producaoTeste(linhas, area);
      teste = {
        filtrado: producaoTeste(filtradas, area),
        doDia,
        // Toda medida com registro no dia (o cartão da tela mostra só as com pacote).
        porMedida: idsComRegistro.map((id) => ({
          medida: metros(id),
          ...producaoTeste(linhas.filter((l) => l.medidaId === id), area),
        })),
      };
      ritmoDoDia = porHora(doDia.testadas);
    } else {
      const doMontagem = dados.montagem.filter((l) => l.dia === dia);
      const operadoras = (ls: readonly LinhaMontagemHistorico[]): OperadoraDoDia[] => {
        const grupos = new Map<string, LinhaMontagemHistorico[]>();
        for (const l of ls) {
          if (l.operadoraId === null) continue;
          grupos.set(l.operadoraId, [...(grupos.get(l.operadoraId) ?? []), l]);
        }
        return [...grupos.values()]
          .map((g) => {
            const linhasOp = new Map<string, LinhaDaOperadora & { ordem: number }>();
            for (const l of g) {
              const chave = `${l.medidaId}:${l.mesaNumero ?? "-"}`;
              const atual = linhasOp.get(chave) ?? { medida: metros(l.medidaId), mesa: l.mesaNumero, placas: 0, ordem: ordem(l.medidaId) };
              atual.placas += l.placas;
              linhasOp.set(chave, atual);
            }
            const lista = [...linhasOp.values()]
              .filter((x) => x.placas !== 0)
              .toSorted((a, b) => a.ordem - b.ordem || (a.mesa ?? 0) - (b.mesa ?? 0))
              .map(({ medida: m, mesa, placas }) => ({ medida: m, mesa, placas }));
            return { nome: g[0].operadoraNome ?? "Operadora", total: lista.reduce((s, x) => s + x.placas, 0), linhas: lista };
          })
          .filter((o) => o.total > 0)
          .toSorted((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
      };
      const porOperadoraDoDia = operadoras(doMontagem);
      const porOperadora = operadoras(daMedida(doMontagem));
      const contagem = (ops: OperadoraDoDia[]) => (ops.length ? ops.length : (j?.operadorasInformadas ?? null));
      montagem = {
        filtrado: { montadas: valor, areaM2: areaDe("mon", filtradas, area), operadoras: contagem(porOperadora) },
        doDia: { montadas: valorDoDia, areaM2: areaDe("mon", linhas, area), operadoras: contagem(porOperadoraDoDia) },
        porOperadora,
        porMedida: medidasDoDia.map((id) => {
          const ls = linhas.filter((l) => l.medidaId === id);
          const v = valorDoSetor("mon", ls);
          return { medida: metros(id), montadas: typeof v === "number" ? v : 0, areaM2: areaDe("mon", ls, area) };
        }),
      };
      ritmoDoDia = porHora(valorDoDia);
    }

    dias.push({
      dia,
      semana: diaDaSemana(dia),
      ehHoje,
      emAndamento,
      inicio,
      termino,
      fechadaEm: j?.fechadaEm ?? null,
      produtivoMin: produtivo,
      paradoMin: tempos?.paradoMin ?? null,
      refeicaoMin: tempos?.refeicaoMin ?? null,
      valor,
      valorDoDia,
      meta,
      pctMeta: pctMeta(valorDoDia, meta),
      pctBarra: pctBarra(valorDoDia, meta),
      faltam: "faltam" in conta ? conta.faltam : null,
      acima: "acima" in conta ? conta.acima : null,
      areaM2: areaDe(setor, filtradas, area),
      medidas: medidasDoDia.map(metros),
      origens,
      semHorario,
      fechadoComZero,
      paraRevisar: fechadoComZero && !j?.revisadaEm,
      ritmo: ritmoDoDia,
      injetora,
      montagem,
      teste,
      lotes: setor === "mon" ? [] : lotesDoDia(dados.lotes ?? [], dia, dados.medidas),
    });
  }

  return {
    setorId: setor,
    de: dados.de,
    ate: dados.ate,
    hoje: dados.hoje,
    medida,
    medidaId: idsDaMedida ? ([...idsDaMedida][0] ?? null) : null,
    medidasAtivas: dados.medidas
      .filter((m) => m.ativa)
      .toSorted((a, b) => a.ordem - b.ordem)
      .map((m) => Number(m.comprimentoM)),
    medidasDoCadastro: dados.medidas
      .filter((m) => m.ativa)
      .toSorted((a, b) => a.ordem - b.ordem)
      .map((m) => ({ id: m.id, metros: Number(m.comprimentoM) })),
    dias,
    resumo: resumir(setor, dias, medida, metaVigente(dados.metas, setor, dados.ate)),
  };
}

function resumir(setor: SetorId, dias: readonly DiaDoHistorico[], medida: number | null, meta: number): ResumoDoHistorico {
  const soma = (f: (d: DiaDoHistorico) => number) => dias.reduce((s, d) => s + f(d), 0);
  const valor = soma((d) => d.valor);
  const comHorario = dias.filter((d) => d.produtivoMin !== null && !d.semHorario);
  const produtivo = comHorario.reduce((s, d) => s + (d.produtivoMin ?? 0), 0);
  const tempoNulo = medida !== null || comHorario.length === 0;

  let pior: { dia: string; perdaPct: number } | null = null;
  if (setor === "tes" && dias.length > 1) {
    for (const d of dias) {
      const p = d.teste?.filtrado.perdaPct ?? null;
      if (p !== null && (!pior || p > pior.perdaPct)) pior = { dia: d.dia, perdaPct: p };
    }
  }

  let destaque: { nome: string; placas: number; dia: string } | null = null;
  if (setor === "mon") {
    for (const d of dias) {
      for (const o of d.montagem?.porOperadora ?? []) {
        if (!destaque || o.total > destaque.placas) destaque = { nome: o.nome, placas: o.total, dia: d.dia };
      }
    }
  }
  const horasMon = comHorario.reduce((s, d) => s + (d.produtivoMin ?? 0), 0);

  return {
    dias: dias.length,
    valor,
    mediaPorDia: dias.length ? valor / dias.length : null,
    meta,
    areaM2: Math.round(soma((d) => d.areaM2) * 100) / 100,
    produtivoMin: tempoNulo ? null : produtivo,
    paradoMin: tempoNulo ? null : comHorario.reduce((s, d) => s + (d.paradoMin ?? 0), 0),
    mediaProdutivoMin: tempoNulo ? null : produtivo / comHorario.length,
    injetora: setor === "inj" ? somarInjetora(dias.map((d) => d.injetora!.filtrado)) : null,
    montagem:
      setor === "mon"
        ? {
            ritmo: ritmo(comHorario.reduce((s, d) => s + d.valorDoDia, 0), horasMon),
            destaque,
            paraRevisar: dias.filter((d) => d.paraRevisar).length,
          }
        : null,
    teste: setor === "tes" ? { ...somarTeste(dias.map((d) => d.teste!.filtrado)), pior } : null,
  };
}

const TIPOS_PERDA_DO_LOTE: readonly TipoRegistro[] = [
  "inj_perda_cab_meio",
  "inj_perda_cab_total",
  "inj_perda_can_meio",
  "inj_perda_can_total",
  "tes_defeito_caninho",
  "tes_defeito_cabecote",
];

/** Os lotes de um dia, na ordem da sequência, com as medidas na ordem do cadastro. */
export function lotesDoDia(
  linhas: readonly LinhaLoteHistorico[],
  dia: string,
  medidas: readonly MedidaHistorico[],
): LoteDoHistorico[] {
  const porId = new Map(medidas.map((m) => [m.id, m]));
  const lotes = new Map<string, LoteDoHistorico>();
  for (const l of linhas) {
    if (l.dia !== dia) continue;
    let lote = lotes.get(l.loteId);
    if (!lote) {
      lote = {
        id: l.loteId,
        sequencia: l.sequencia,
        abertoEm: l.abertoEm,
        fechadoEm: l.fechadoEm,
        motivo: l.motivo,
        porMedida: [],
        placas: 0,
        pacotes: 0,
        perdas: 0,
      };
      lotes.set(l.loteId, lote);
    }
    if (l.medidaId === null || l.tipo === null) continue;
    let m = lote.porMedida.find((x) => x.medidaId === l.medidaId);
    if (!m) {
      m = { medidaId: l.medidaId, medida: Number(porId.get(l.medidaId)?.comprimentoM ?? l.medidaId), porTipo: {}, placas: 0, pacotes: 0, perdas: 0 };
      lote.porMedida.push(m);
    }
    const t = (m.porTipo[l.tipo] ??= { quantidade: 0, placas: 0 });
    t.quantidade += l.quantidade;
    t.placas += l.placas;
    if (l.tipo === "inj_boa2" || l.tipo === "inj_boa1" || l.tipo === "tes_pacote") {
      m.placas += l.placas;
      lote.placas += l.placas;
    }
    if (l.tipo === "tes_pacote") {
      m.pacotes += l.quantidade;
      lote.pacotes += l.quantidade;
    }
    if (TIPOS_PERDA_DO_LOTE.includes(l.tipo)) {
      m.perdas += l.quantidade;
      lote.perdas += l.quantidade;
    }
  }
  const ordem = (id: number) => porId.get(id)?.ordem ?? 99;
  return [...lotes.values()]
    .map((l) => ({ ...l, porMedida: l.porMedida.toSorted((a, b) => ordem(a.medidaId) - ordem(b.medidaId)) }))
    .toSorted((a, b) => a.sequencia - b.sequencia);
}
