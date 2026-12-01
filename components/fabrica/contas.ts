// Contas das telas de operador da Injetora e do Teste & Embalagem (SCRUM-49, 50, 52, 56, 57, 59), a partir
// do `EstadoDoSetor` (já com as operações otimistas aplicadas). Puras: sem React, sem rede e sem relógio
// próprio (quem chama passa o "agora"). As regras vêm de lib/dominio (injetora, teste, metas, producao).
import type { EstadoDoSetor, LoteAnterior, RegistroRecente } from "@/lib/consultas/setor";
import { boas, ciclosPerdidos, type ContagemInjetora, eficiencia, perdas } from "@/lib/dominio/injetora";
import { bateMeta, faltam as contaFaltam, pctBarra, pctMeta, ritmo } from "@/lib/dominio/metas";
import { areaDoSetor, type TipoRegistro } from "@/lib/dominio/producao";
import type { SetorId } from "@/lib/dominio/tablets";
import { LIMITE_APROVACAO, aprovacao, perdaTeste, placasPorPacote, testadas } from "@/lib/dominio/teste";
import { diaDe, formatarDuracaoLonga } from "@/lib/dominio/tempo";
import { formatarArea, formatarMedida, formatarNumero, plural } from "@/lib/formatar";

// ---------------------------------------------------------------------------
// Formatação com uma casa fixa ("92,0%", "10,0")
// ---------------------------------------------------------------------------

const UMA_CASA = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** `92 → "92,0"`; `null → "—"`. */
export function umaCasa(n: number | null): string {
  return n === null || !Number.isFinite(n) ? "—" : UMA_CASA.format(n + 0);
}

/** `98.8 → "98,8%"`; `null → "—"`. */
export function pctUmaCasa(n: number | null): string {
  return n === null || !Number.isFinite(n) ? "—" : `${umaCasa(n)}%`;
}

// ---------------------------------------------------------------------------
// Medidas
// ---------------------------------------------------------------------------

export type MedidaDaTela = { id: number; metros: number; area: number };

export function medidasDaTela(estado: EstadoDoSetor): MedidaDaTela[] {
  return estado.config.medidas.map((m) => ({ id: m.id, metros: m.comprimentoM, area: m.areaM2 }));
}

function medida(estado: EstadoDoSetor, id: number): MedidaDaTela {
  const m = estado.config.medidas.find((x) => x.id === id);
  return m ? { id, metros: m.comprimentoM, area: m.areaM2 } : { id, metros: 0, area: 0 };
}

/** "3 m" da medida (vazio se a medida não está no cadastro). */
export function metrosDe(estado: EstadoDoSetor, id: number): string {
  const m = estado.config.medidas.find((x) => x.id === id);
  return m ? formatarMedida(m.comprimentoM, "curta") : "";
}

/**
 * Tamanho do lote/pacote atual: o do lote aberto; sem lote, o escolhido no aparelho, o do último lote de hoje,
 * o do último registro, 3 m, ou a primeira medida (decisão do SCRUM-49/56: "o último tamanho usado; sem histórico, 3 m").
 */
export function medidaAtual(estado: EstadoDoSetor, escolhidaSemLote: number | null = null): number {
  if (estado.lote) return estado.lote.medidaId;
  const valida = (id: number | null | undefined) =>
    id !== null && id !== undefined && estado.config.medidas.some((m) => m.id === id) ? id : null;
  return (
    valida(escolhidaSemLote) ??
    valida(estado.loteAnterior?.medidaId) ??
    valida(estado.ultimosRegistros[0]?.medidaId) ??
    estado.config.medidas.find((m) => m.comprimentoM === 3)?.id ??
    estado.config.medidas[0]?.id ??
    0
  );
}

// ---------------------------------------------------------------------------
// Totais
// ---------------------------------------------------------------------------

export type Soma = { quantidade: number; placas: number; ciclos: number };
export type SomaPorTipo = Partial<Record<TipoRegistro, Soma>>;

function somar(linhas: readonly { tipo: TipoRegistro; quantidade: number; placas: number; ciclos: number }[]): SomaPorTipo {
  const s: SomaPorTipo = {};
  for (const l of linhas) {
    const t = (s[l.tipo] ??= { quantidade: 0, placas: 0, ciclos: 0 });
    t.quantidade += l.quantidade;
    t.placas += l.placas;
    t.ciclos += l.ciclos;
  }
  return s;
}

/**
 * Totais do lote aberto, por tipo. Sem lote (antes do primeiro toque do dia, ou depois de o dia fechar o lote),
 * soma os registros otimistas ainda sem lote: o primeiro toque sobe "no lote" na hora, antes do servidor abrir o lote.
 */
export function totaisDoLote(estado: EstadoDoSetor): SomaPorTipo {
  if (estado.lote) return somar(estado.lote.totais);
  return somar(estado.ultimosRegistros.filter((r) => r.loteId === null));
}

export function totaisDoDia(estado: EstadoDoSetor): SomaPorTipo {
  return somar(estado.totais.porTipo);
}

const q = (s: SomaPorTipo, t: TipoRegistro) => s[t]?.quantidade ?? 0;
const pl = (s: SomaPorTipo, t: TipoRegistro) => s[t]?.placas ?? 0;
const somaCiclos = (s: SomaPorTipo) => Object.values(s).reduce((n, t) => n + (t?.ciclos ?? 0), 0);

function contagemInjetora(s: SomaPorTipo): ContagemInjetora {
  return {
    inj_boa2: q(s, "inj_boa2"),
    inj_boa1: q(s, "inj_boa1"),
    inj_vazio: q(s, "inj_vazio"),
    inj_perda_cab_meio: q(s, "inj_perda_cab_meio"),
    inj_perda_cab_total: q(s, "inj_perda_cab_total"),
    inj_perda_can_meio: q(s, "inj_perda_can_meio"),
    inj_perda_can_total: q(s, "inj_perda_can_total"),
  };
}

/** Placas que contam, hoje, numa medida (somando lotes fechados e o aberto). */
function placasHojeNaMedida(estado: EstadoDoSetor, medidaId: number, contam: readonly TipoRegistro[]): number {
  return estado.totais.porTipoEMedida
    .filter((l) => l.medidaId === medidaId && contam.includes(l.tipo))
    .reduce((n, l) => n + l.placas, 0);
}

function areaDoDia(estado: EstadoDoSetor): number {
  const areas = Object.fromEntries(estado.config.medidas.map((m) => [m.id, m.areaM2]));
  return areaDoSetor(estado.setorId, estado.totais.porTipoEMedida, areas);
}

// ---------------------------------------------------------------------------
// Tempo, ritmo e previsão
// ---------------------------------------------------------------------------

const minutosEntre = (de: string | Date, ate: Date) => (ate.getTime() - new Date(de).getTime()) / 60_000;

/** Fim da conta do dia: a hora do fechamento (dia fechado) ou agora. */
function fimDoDia(estado: EstadoDoSetor, agora: Date): Date {
  return estado.jornada?.fechadaEm ? new Date(estado.jornada.fechadaEm) : agora;
}

/** Tempo ativo = do primeiro registro do dia até agora (pausas ainda não existem: SCRUM-47). */
export function minutosAtivos(estado: EstadoDoSetor, agora: Date): number {
  const primeiro = estado.totais.primeiroEm;
  return primeiro ? Math.max(0, minutosEntre(primeiro, fimDoDia(estado, agora))) : 0;
}

/** "Bate a meta" igual ao `previsaoDoDia` do RH · Agora: previsão que cai no dia seguinte vira "—". */
export function previsaoDaMeta(agora: Date, falta: number, porHora: number | null): string {
  if (falta > 0 && porHora !== null && porHora > 0) {
    const quando = new Date(agora.getTime() + (falta / porHora) * 3_600_000);
    if (diaDe(quando) !== diaDe(agora)) return "—";
  }
  return bateMeta(agora, falta, porHora);
}

// ---------------------------------------------------------------------------
// Azulejos
// ---------------------------------------------------------------------------

export type TomValor = "neutro" | "boa" | "atencao" | "perda";
export type ItemAzulejo = { rotulo: string; valor: string; tom: TomValor };

const az = (rotulo: string, valor: string, tom: TomValor = "neutro"): ItemAzulejo => ({ rotulo, valor, tom });

/** Herói do dia, igual nos dois setores: `{valor} / {meta}`, %, barra. */
export type MetaDoDia = { valor: number; meta: number; pct: number | null; pctBarra: number | null };

function metaDoDia(valor: number, meta: number): MetaDoDia {
  return { valor, meta, pct: pctMeta(valor, meta), pctBarra: pctBarra(valor, meta) };
}

/** Faltam / Acima, Ritmo e Bate a meta (os três primeiros azulejos do dia). */
function azulejosDaMeta(estado: EstadoDoSetor, valor: number, agora: Date): ItemAzulejo[] {
  const conta = contaFaltam(valor, estado.config.meta);
  const falta = "faltam" in conta ? conta.faltam : 0;
  const porHora = estado.totais.primeiroEm ? ritmo(valor, minutosAtivos(estado, agora)) : null;
  const fechado = Boolean(estado.jornada?.fechadaEm);
  // Dia fechado sem bater a meta não tem mais previsão.
  const bate = fechado ? bateMeta(fimDoDia(estado, agora), falta, null) : previsaoDaMeta(agora, falta, porHora);
  return [
    "faltam" in conta ? az("Faltam", formatarNumero(conta.faltam)) : az("Acima", `+${formatarNumero(conta.acima)}`, "boa"),
    az("Ritmo", porHora === null ? "—" : `${formatarNumero(porHora)}/h`),
    az("Bate a meta", valor === 0 && falta > 0 ? "—" : bate),
  ];
}

// ---------------------------------------------------------------------------
// Injetora
// ---------------------------------------------------------------------------

export const TIPOS_PERDA_INJ = [
  "inj_perda_cab_meio",
  "inj_perda_cab_total",
  "inj_perda_can_meio",
  "inj_perda_can_total",
] as const satisfies readonly TipoRegistro[];

export type TelaInjetora = {
  medida: MedidaDaTela;
  /** Quantidade de cada tipo no lote (os contadores "no lote" do teclado). */
  noLote: Record<
    "inj_boa2" | "inj_boa1" | "inj_vazio" | (typeof TIPOS_PERDA_INJ)[number],
    number
  >;
  lote: { boas: number; perdas: number; vazios: number; area: number; tempo: string; azulejos: ItemAzulejo[] };
  dia: MetaDoDia & { azulejos: ItemAzulejo[] };
  /** Placas boas de hoje em cada tamanho. */
  porMedida: { medida: MedidaDaTela; placas: number }[];
};

export function telaInjetora(estado: EstadoDoSetor, agora: Date, escolhidaSemLote: number | null = null): TelaInjetora {
  const m = medida(estado, medidaAtual(estado, escolhidaSemLote));
  const tl = totaisDoLote(estado);
  const td = totaisDoDia(estado);
  const cl = contagemInjetora(tl);
  const cd = contagemInjetora(td);

  const boasLote = boas(cl);
  const ciclosLote = somaCiclos(tl);
  const ciclosDia = somaCiclos(td);
  const tempoLote = estado.lote ? formatarDuracaoLonga(minutosEntre(estado.lote.abertoEm, fimDoDia(estado, agora))) : "0min";
  const valorDia = estado.totais.valor;

  return {
    medida: m,
    noLote: {
      inj_boa2: q(tl, "inj_boa2"),
      inj_boa1: q(tl, "inj_boa1"),
      inj_vazio: q(tl, "inj_vazio"),
      inj_perda_cab_meio: q(tl, "inj_perda_cab_meio"),
      inj_perda_cab_total: q(tl, "inj_perda_cab_total"),
      inj_perda_can_meio: q(tl, "inj_perda_can_meio"),
      inj_perda_can_total: q(tl, "inj_perda_can_total"),
    },
    lote: {
      boas: boasLote,
      perdas: perdas(cl),
      vazios: q(tl, "inj_vazio"),
      area: boasLote * m.area,
      tempo: tempoLote,
      azulejos: [
        az("Área", formatarArea(boasLote * m.area)),
        az("Eficiência", pctUmaCasa(eficiencia(cl))),
        az("Tempo do lote", tempoLote),
        // Ciclos no início = ciclos do dia quando o lote abriu = ciclos do dia − ciclos do lote (vale do 2º lote em diante).
        az("Ciclos no início", formatarNumero(ciclosDia - ciclosLote)),
        az("Ciclos agora", formatarNumero(ciclosDia)),
        az("Δ ciclos do lote", formatarNumero(ciclosLote)),
      ],
    },
    dia: {
      ...metaDoDia(valorDia, estado.config.meta),
      azulejos: [
        ...azulejosDaMeta(estado, valorDia, agora),
        az("Eficiência", pctUmaCasa(eficiencia(cd))),
        az("Perdidas", formatarNumero(perdas(cd)), "perda"),
        az("Vazios", formatarNumero(q(td, "inj_vazio")), "atencao"),
        az("Ciclos perdidos", formatarNumero(ciclosPerdidos(cd)), "perda"),
        az("Lotes hoje", formatarNumero(estado.lotesHoje)),
        az("Ciclos", formatarNumero(ciclosDia)),
        az("Área", formatarArea(areaDoDia(estado))),
        az("Tempo ativo", formatarDuracaoLonga(minutosAtivos(estado, agora))),
        // Soma das pausas não planejadas de hoje, inclusive as "Sem motivo" (SCRUM-47 `temposDoDia`).
        az("Tempo parado", formatarDuracaoLonga(estado.tempos?.paradoMin ?? 0)),
      ],
    },
    porMedida: medidasDaTela(estado).map((x) => ({
      medida: x,
      placas: placasHojeNaMedida(estado, x.id, ["inj_boa2", "inj_boa1"]),
    })),
  };
}

/** `240 placas boas · 3 perdas · 1 cabeça vazia · 360 m² · 8h 14min`. */
export function resumoDoLote(t: Pick<TelaInjetora["lote"], "boas" | "perdas" | "vazios" | "area" | "tempo">): string {
  return [
    plural(t.boas, "placa boa", "placas boas"),
    plural(t.perdas, "perda"),
    plural(t.vazios, "cabeça vazia", "cabeças vazias"),
    formatarArea(t.area),
    t.tempo,
  ].join(" · ");
}

// ---------------------------------------------------------------------------
// Teste & Embalagem
// ---------------------------------------------------------------------------

export type TelaTeste = {
  medida: MedidaDaTela;
  noPacote: { pacotes: number; caninho: number; cabecote: number };
  pacote: {
    embaladas: number;
    pacotes: number;
    caninho: number;
    cabecote: number;
    defeitos: number;
    area: number;
    azulejos: ItemAzulejo[];
  };
  dia: MetaDoDia & { pacotes: number; azulejos: ItemAzulejo[] };
  porMedida: { medida: MedidaDaTela; placas: number }[];
  /** Saldo físico de pacotes no tamanho atual; `null` = nenhum movimento. */
  estoque: number | null;
  opsAbertas: number;
};

export function telaTeste(estado: EstadoDoSetor, agora: Date, escolhidaSemLote: number | null = null): TelaTeste {
  const m = medida(estado, medidaAtual(estado, escolhidaSemLote));
  const tl = totaisDoLote(estado);
  const td = totaisDoDia(estado);

  const emb = pl(tl, "tes_pacote");
  const can = q(tl, "tes_defeito_caninho");
  const cab = q(tl, "tes_defeito_cabecote");
  const def = can + cab;

  const embDia = estado.totais.valor;
  const pacDia = q(td, "tes_pacote");
  const canDia = q(td, "tes_defeito_caninho");
  const cabDia = q(td, "tes_defeito_cabecote");
  const defDia = canDia + cabDia;
  const aprovDia = aprovacao(embDia, defDia);

  return {
    medida: m,
    noPacote: { pacotes: q(tl, "tes_pacote"), caninho: can, cabecote: cab },
    pacote: {
      embaladas: emb,
      pacotes: q(tl, "tes_pacote"),
      caninho: can,
      cabecote: cab,
      defeitos: def,
      area: emb * m.area,
      azulejos: [
        az("Testadas", formatarNumero(testadas(emb, def))),
        az("Pacotes", formatarNumero(q(tl, "tes_pacote"))),
        az("Defeitos", formatarNumero(def), "perda"),
        az("Aprovação", pctUmaCasa(aprovacao(emb, def))),
        az("% perda", pctUmaCasa(perdaTeste(emb, def)), "perda"),
        az("Área embalada", formatarArea(emb * m.area)),
      ],
    },
    dia: {
      ...metaDoDia(embDia, estado.config.meta),
      pacotes: pacDia,
      azulejos: [
        ...azulejosDaMeta(estado, embDia, agora),
        az(
          "Aprovação",
          pctUmaCasa(aprovDia),
          aprovDia === null ? "neutro" : aprovDia < LIMITE_APROVACAO ? "atencao" : "boa",
        ),
        az("Defeitos", formatarNumero(defDia), "perda"),
        az("Caninho", formatarNumero(canDia), "perda"),
        az("Cabeçote", formatarNumero(cabDia), "perda"),
        az("% perda", pctUmaCasa(perdaTeste(embDia, defDia)), "perda"),
        az("Testadas", formatarNumero(testadas(embDia, defDia))),
        az("Placas/pacote", umaCasa(placasPorPacote(embDia, pacDia))),
        az("Área embalada", formatarArea(areaDoDia(estado))),
        az("Tempo ativo", formatarDuracaoLonga(minutosAtivos(estado, agora))),
      ],
    },
    porMedida: medidasDaTela(estado).map((x) => ({
      medida: x,
      placas: placasHojeNaMedida(estado, x.id, ["tes_pacote"]),
    })),
    estoque: estado.estoque?.porMedida.find((e) => e.medidaId === m.id)?.pacotes ?? null,
    opsAbertas: estado.estoque?.opsAbertas ?? 0,
  };
}

/** `300 placas embaladas · 30 pacotes · 26 defeitos (1 caninho, 25 cabeçote) · 450 m²`. */
export function resumoDoPacote(
  t: Pick<TelaTeste["pacote"], "embaladas" | "pacotes" | "defeitos" | "caninho" | "cabecote" | "area">,
): string {
  return [
    plural(t.embaladas, "placa embalada", "placas embaladas"),
    plural(t.pacotes, "pacote"),
    `${plural(t.defeitos, "defeito")} (${formatarNumero(t.caninho)} caninho, ${formatarNumero(t.cabecote)} cabeçote)`,
    formatarArea(t.area),
  ].join(" · ");
}

/** `Nenhuma aberta`, `1 aberta`, `3 abertas`. */
export function textoDasOps(n: number): string {
  if (n <= 0) return "Nenhuma aberta";
  return n === 1 ? "1 aberta" : `${formatarNumero(n)} abertas`;
}

// ---------------------------------------------------------------------------
// Último registro e Desfazer
// ---------------------------------------------------------------------------

/** Registros desfeitos (alvo de um `desfazer`). */
function desfeitos(registros: readonly RegistroRecente[]): Set<string> {
  return new Set(
    registros.filter((r) => r.natureza === "desfazer" && r.estornaId).map((r) => r.estornaId as string),
  );
}

/**
 * O "último" evento que a tela mostra: o mais novo que não é um `desfazer` nem foi desfeito
 * (desfeito, o anterior passa a ser o último).
 */
export function registroVisivel(registros: readonly RegistroRecente[]): RegistroRecente | null {
  const fora = desfeitos(registros);
  return registros.find((r) => r.natureza !== "desfazer" && !fora.has(r.id)) ?? null;
}

/**
 * O toque que o `Desfazer` desfaz, ou `null`: o último evento visível, se for um "+" (natureza `toque`) do lote
 * aberto. Depois de desfeito, o anterior também pode ser desfeito, em cadeia, até encontrar um ajuste (`−1`),
 * um registro de outro lote (fechamento) ou o começo.
 */
export function alvoDoDesfazer(registros: readonly RegistroRecente[], loteAbertoId: string | null): string | null {
  const r = registroVisivel(registros);
  if (!r || r.natureza !== "toque" || r.quantidade <= 0) return null;
  return r.loteId === loteAbertoId ? r.id : null;
}

export type CorDoEvento = "boa" | "vazio" | "perda" | "ajuste" | "info";

export type EventoUltimo = {
  /** ISO. */
  em: string;
  texto: string;
  cor: CorDoEvento;
  /** Id do toque que o `Desfazer` desfaz; `null` = sem `Desfazer`. */
  alvoDesfazer: string | null;
  /** Lote/pacote fechado agora há pouco que o "Reabrir" volta a abrir (descartando o novo, ainda vazio). */
  reabrir?: { loteId: string; loteAtualId: string } | null;
};

const PARTE_PERDA: Record<(typeof TIPOS_PERDA_INJ)[number], string> = {
  inj_perda_cab_meio: "cabeçote meio",
  inj_perda_cab_total: "cabeçote total",
  inj_perda_can_meio: "caninho meio",
  inj_perda_can_total: "caninho total",
};

/** Texto do registro na caixa "Último registro". */
export function textoDoRegistro(r: RegistroRecente, metros: string): string {
  const menos = r.quantidade < 0;
  const sinal = menos ? "−1" : "+1";
  switch (r.tipo) {
    case "inj_boa2":
      return `${sinal} placa boa ${metros}`;
    case "inj_boa1":
      return `${sinal} placa (1 ciclo) ${metros}`;
    case "inj_vazio":
      return `${sinal} cabeça vazia`;
    case "inj_perda_cab_meio":
    case "inj_perda_cab_total":
    case "inj_perda_can_meio":
    case "inj_perda_can_total":
      return menos ? `−1 perda ${PARTE_PERDA[r.tipo]}` : `Perda · ${PARTE_PERDA[r.tipo]}`;
    case "tes_pacote":
      return menos ? `−1 pacote ${metros}` : `+1 pacote ${metros} · ${plural(r.placas, "placa")}`;
    case "tes_defeito_caninho":
      return menos ? `−1 defeito caninho ${metros}` : `Defeito · caninho ${metros}`;
    case "tes_defeito_cabecote":
      return menos ? `−1 defeito cabeçote ${metros}` : `Defeito · cabeçote ${metros}`;
    default:
      return `${sinal} placa ${metros}`;
  }
}

function corDoRegistro(r: RegistroRecente): CorDoEvento {
  if (r.quantidade < 0) return "ajuste";
  if (r.tipo === "inj_vazio") return "vazio";
  if (r.tipo === "inj_boa2" || r.tipo === "inj_boa1" || r.tipo === "tes_pacote") return "boa";
  return "perda";
}

/** Fechamento de lote que a própria tela acabou de mandar (ainda sem `loteAnterior` do servidor). */
export type FechamentoLocal = { novoLoteId: string; medidaAntigaId: number; loteAntigoId?: string };

function fechamentoDoLoteAberto(
  estado: EstadoDoSetor,
  local: FechamentoLocal | null,
): { medidaAntigaId: number; em: string; loteAntigoId: string | null } | null {
  const lote = estado.lote;
  if (!lote) return null;
  if (local && local.novoLoteId === lote.id) {
    return { medidaAntigaId: local.medidaAntigaId, em: lote.abertoEm, loteAntigoId: local.loteAntigoId ?? null };
  }
  const ant: LoteAnterior | null = estado.loteAnterior;
  if (ant && ant.sequencia === lote.sequencia - 1 && (ant.motivo === "manual" || ant.motivo === "troca_medida")) {
    return { medidaAntigaId: ant.medidaId, em: ant.fechadoEm, loteAntigoId: ant.id };
  }
  return null;
}

/**
 * O que a caixa "Último registro" mostra: o último registro visível, ou o fechamento do lote anterior
 * (`Lote 3 m fechado · novo lote 4 m`, informativo, sem `Desfazer`) quando nada foi registrado no lote novo.
 * `null` = `Nenhum registro ainda`.
 */
export function ultimoEvento(
  estado: EstadoDoSetor,
  nomeDoLote: "lote" | "pacote",
  local: FechamentoLocal | null = null,
): EventoUltimo | null {
  const r = registroVisivel(estado.ultimosRegistros);
  const loteId = estado.lote?.id ?? null;
  const fechamento = fechamentoDoLoteAberto(estado, local);
  if (fechamento && estado.lote && (!r || r.loteId !== loteId)) {
    const nome = nomeDoLote === "lote" ? "Lote" : "Pacote";
    return {
      em: fechamento.em,
      texto: `${nome} ${metrosDe(estado, fechamento.medidaAntigaId)} fechado · novo ${nomeDoLote} ${metrosDe(estado, estado.lote.medidaId)}`,
      cor: "info",
      alvoDesfazer: null,
      reabrir: fechamento.loteAntigoId ? { loteId: fechamento.loteAntigoId, loteAtualId: estado.lote.id } : null,
    };
  }
  if (!r) return null;
  return {
    em: r.ocorridoEm,
    texto: textoDoRegistro(r, metrosDe(estado, r.medidaId)),
    cor: corDoRegistro(r),
    alvoDesfazer: alvoDoDesfazer(estado.ultimosRegistros, loteId),
  };
}

/** Setor que usa esta tela (para a cor do evento informativo). */
export type SetorDaTela = Extract<SetorId, "inj" | "tes">;
