// Estado do setor para o tablet (SCRUM-39): configuração, jornada de hoje, lote aberto com totais,
// totais do dia por tipo, últimos 50 registros, a parada (SCRUM-47) e, por setor: lotes de hoje
// (Injetora e Teste), estoque e OP (Teste, SCRUM-59), mesas, operadoras e produção por mesa (Montagem).
// Só de servidor. "Hoje" não é cacheado (leitura direta); só a configuração (`configDoSetor`) usa `use cache`.
// Não confere o tablet: quem chama (a rota `/api/tablet/estado`) é que confere.
//
// `montarEstado` é pura (recebe as linhas lidas e o "agora"); `lerDadosDoSetor` lê o banco.
import { cache } from "react";
import { type AnyColumn, and, count, desc, eq, gte, inArray, isNotNull, isNull, lt, max, or, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { dbLeitura } from "../db/cliente";
import {
  botaoEsp32,
  estoqueMovimento,
  jornada,
  lote,
  medida,
  mesa,
  operadora,
  ordemProducao,
  pausa,
  pausaCategoria,
  pausaMotivo,
  pulsoEsp32,
  registroProducao,
  setor,
  setorConfig,
  setorEstado,
  vMontagemDia,
  vProducaoDia,
} from "../db/schema";
import { TAG_CONFIG_PAUSAS } from "../cache/tags";
import { type PausaDoDia, temposDoDia, type TemposDoDia, ultimaAtividade } from "../dominio/pausas";
import { SEM_PRODUCAO, type TipoRegistro, valorDoSetor } from "../dominio/producao";
import { versaoAindaVale, versaoComPrazo, versaoDoSetor } from "../dominio/setor-estado";
import type { SetorId } from "../dominio/tablets";
import { diaDe } from "../dominio/tempo";
import {
  type AtividadeDoSetor,
  type Leitor,
  lerAtividade,
  lerMetasDoDia,
  META_DO_DIA_PADRAO,
  metaDoDia,
  type ParadaDoSetor,
  paradaDoSetor,
  prazoDaParada,
  type SemMudanca,
  type SituacaoSetor,
  situacaoDaParada,
} from "./agora";

// ---------------------------------------------------------------------------
// Configuração (cacheada)
// ---------------------------------------------------------------------------

export type MedidaDaConfig = { id: number; comprimentoM: number; areaM2: number; ordem: number };

/** Categoria do "Por que parou?" com os motivos dela para o setor (os do setor e os comuns, na ordem). */
export type CategoriaDePausa = {
  id: string;
  nome: string;
  /** Pergunta do 2º passo ("QUAL MANUTENÇÃO?"); `null` em Outro. */
  pergunta: string | null;
  cor: string;
  icone: string;
  planejada: boolean;
  motivos: { id: string; nome: string }[];
};

export type ConfigDoSetor = {
  setorId: SetorId;
  /** Meta do dia por vigência (`meta_setor`, SCRUM-51); sem linha vigente = 270. */
  meta: number;
  /** Minutos sem toque até o aviso de parada; `null` se o setor não tem linha em `setor_config`. */
  minutosAvisoParada: number | null;
  /** Só Teste & Embalagem; `null` nos outros. */
  placasPorPacote: { padrao: number | null; min: number | null; max: number | null };
  /** `HH:MM:SS` ou `null`. */
  inicioJornada: string | null;
  fechamentoAutomatico: string | null;
  /** Medidas ativas, na ordem do cadastro. */
  medidas: MedidaDaConfig[];
  /** Catálogo de pausas do setor (SCRUM-47): categorias ativas, na ordem, com os motivos ativos. */
  pausas: CategoriaDePausa[];
};

/** Categorias ativas e os motivos ativos do setor (setor nulo = comum aos três). */
export async function lerCatalogoDePausas(setorId: SetorId, db: Leitor): Promise<CategoriaDePausa[]> {
  const [categorias, motivos] = await Promise.all([
    db.select().from(pausaCategoria).where(eq(pausaCategoria.ativa, true)).orderBy(pausaCategoria.ordem),
    db
      .select({
        id: pausaMotivo.id,
        categoriaId: pausaMotivo.categoriaId,
        setorId: pausaMotivo.setorId,
        nome: pausaMotivo.nome,
        ordem: pausaMotivo.ordem,
      })
      .from(pausaMotivo)
      .where(and(eq(pausaMotivo.ativo, true), or(isNull(pausaMotivo.setorId), eq(pausaMotivo.setorId, setorId))))
      .orderBy(pausaMotivo.ordem, pausaMotivo.nome),
  ]);
  return categorias.map((c) => ({
    id: c.id,
    nome: c.nome,
    pergunta: c.pergunta,
    cor: c.cor,
    icone: c.icone,
    planejada: c.planejada,
    // Os do setor primeiro, depois os comuns (cada grupo na ordem do cadastro).
    motivos: motivos
      .filter((m) => m.categoriaId === c.id)
      .toSorted((a, b) => Number(a.setorId === null) - Number(b.setorId === null) || a.ordem - b.ordem)
      .map((m) => ({ id: m.id, nome: m.nome })),
  }));
}

/** Leitura da configuração, sem cache (os testes chamam esta). */
export async function lerConfigDoSetor(
  setorId: SetorId,
  dia: string,
  db: Leitor,
): Promise<ConfigDoSetor> {
  const [configs, medidas, metas, pausas] = await Promise.all([
    db.select().from(setorConfig).where(eq(setorConfig.setorId, setorId)),
    db
      .select({
        id: medida.id,
        comprimentoM: medida.comprimentoM,
        areaM2: medida.areaM2,
        ordem: medida.ordem,
      })
      .from(medida)
      .where(eq(medida.ativa, true))
      .orderBy(medida.ordem),
    lerMetasDoDia(dia, db, [setorId]),
    lerCatalogoDePausas(setorId, db),
  ]);
  const c = configs[0];
  return {
    setorId,
    meta: metaDoDia(setorId, metas),
    minutosAvisoParada: c?.minutosAvisoParada ?? null,
    placasPorPacote: {
      padrao: c?.placasPorPacotePadrao ?? null,
      min: c?.placasPorPacoteMin ?? null,
      max: c?.placasPorPacoteMax ?? null,
    },
    inicioJornada: c?.inicioJornada ?? null,
    fechamentoAutomatico: c?.fechamentoAutomatico ?? null,
    medidas: medidas.map((m) => ({
      ...m,
      comprimentoM: Number(m.comprimentoM),
      areaM2: Number(m.areaM2),
    })),
    pausas,
  };
}

/**
 * Configuração do setor, em cache por horas. Invalidada por `config:metas`, `config:medidas` e `config:pausas`.
 * Não lê `cookies()`: setor e dia entram como argumento (o dia, para a meta por vigência do SCRUM-51).
 */
export async function configDoSetor(setorId: SetorId, dia: string): Promise<ConfigDoSetor> {
  "use cache";
  cacheLife("hours");
  cacheTag("config:metas", "config:medidas", TAG_CONFIG_PAUSAS);
  return lerConfigDoSetor(setorId, dia, dbLeitura());
}

// ---------------------------------------------------------------------------
// Tipos do estado
// ---------------------------------------------------------------------------

export type TotalPorTipo = {
  tipo: TipoRegistro;
  quantidade: number;
  placas: number;
  ciclos: number;
};

export type TotalPorTipoEMedida = TotalPorTipo & { medidaId: number };

export type JornadaDeHoje = {
  id: string;
  abertaEm: string | null;
  fechadaEm: string | null;
  fechamento: "manual" | "automatico" | "rh" | null;
  fechadaComZero: boolean;
  semHorario: boolean;
};

export type LoteAberto = {
  id: string;
  dia: string;
  medidaId: number;
  sequencia: number;
  abertoEm: string;
  /** Soma dos registros do lote, por tipo. */
  totais: TotalPorTipo[];
};

export type RegistroRecente = {
  id: string;
  tipo: TipoRegistro;
  natureza: "toque" | "ajuste" | "desfazer" | "correcao" | "lancamento";
  quantidade: number;
  placas: number;
  ciclos: number;
  medidaId: number;
  loteId: string | null;
  mesaId: string | null;
  operadoraId: string | null;
  origem: "tablet" | "esp32" | "rh";
  /** Desfazer: o toque desfeito; `−1` de pacote: o pacote estornado. */
  estornaId: string | null;
  ocorridoEm: string;
};

export type MesaDoSetor = {
  id: string;
  numero: number;
  operadoraId: string | null;
  operadoraNome: string | null;
  medidaId: number | null;
  /** Placas montadas hoje nesta mesa (todas as operadoras). */
  quantidade: number;
  /** Placas montadas hoje nesta mesa pela operadora atual. */
  quantidadeOperadora: number;
  /**
   * "Último pulso" da mesa hoje (ISO): o último `mon_placa` de natureza `toque` (tablet ou botão) ou o último
   * pulso guardado como "mesa pendente" (SCRUM-88); `null` sem nenhum dos dois.
   */
  ultimoEm: string | null;
  /** A mesa tem `botao_esp32` ativo vinculado. */
  temBotao: boolean;
  /** `botao_esp32.porta` do botão ativo da mesa; `null` sem botão (ou botão sem porta). */
  botaoPorta: number | null;
};

/** Operadora ativa da Montagem, com os números das mesas ativas em que está (crescentes). */
export type OperadoraDoSetor = { id: string; nome: string; mesas: number[] };

/** Linha de `v_montagem_dia` de hoje: placas por mesa, operadora e medida (as raias usam). */
export type ProducaoDaMontagem = {
  mesaId: string | null;
  operadoraId: string | null;
  /** Nome mesmo de operadora já removida (o histórico não perde o nome). */
  operadoraNome: string | null;
  medidaId: number;
  placas: number;
  /** Último registro (qualquer natureza) desta combinação hoje, ISO. */
  ultimoEm: string;
};

export type LoteAnterior = {
  id: string;
  medidaId: number;
  sequencia: number;
  fechadoEm: string;
  motivo: "manual" | "troca_medida" | "fim_do_dia" | "virada_do_dia";
};

/** Estoque físico e OP abertas (Teste & Embalagem, SCRUM-59). */
export type EstoqueDoSetor = {
  /** Uma linha por medida ativa, na ordem do cadastro; `pacotes` = Σ `estoque_movimento.pacotes`, `null` = nenhum movimento. */
  porMedida: { medidaId: number; pacotes: number | null }[];
  /** OP em estado `aberta` ou `em_producao`, de qualquer medida. */
  opsAbertas: number;
};

export type EstadoDoSetor = {
  setorId: SetorId;
  nome: string;
  dia: string;
  /**
   * `AAAA-MM-DD:versao` (`setor_estado.versao`), com `:<ms>` (prazo) quando o setor rodando vira parado sozinho
   * nesse instante. O dia entra para a virada da meia-noite. Opaca para o cliente.
   */
  versao: string;
  /** Hora do servidor (ISO). */
  atualizadoEm: string;
  situacao: SituacaoSetor;
  /** A pausa aberta ou a parada sem motivo; `null` nas outras situações. */
  parada: ParadaDoSetor | null;
  /**
   * O que o aviso de parada do aparelho usa (SCRUM-60): último toque de hoje, última atividade (toque, fim de
   * pausa ou "Não parou") e o limite em minutos. O aparelho roda `detectarParada` com isso e o relógio do servidor.
   */
  atividade: { ultimoRegistroEm: string | null; ultimaAtividadeEm: string | null; minutosLimite: number };
  /** Refeição, parado e ativo do dia (do primeiro registro até agora, ou até o fechamento); `null` sem registro. */
  tempos: TemposDoDia | null;
  config: ConfigDoSetor;
  jornada: JornadaDeHoje | null;
  /** Só Injetora e Teste & Embalagem; `null` na Montagem ou sem lote aberto. */
  lote: LoteAberto | null;
  /** Lotes do setor com `dia` = hoje (fechados + o aberto). Montagem = 0. */
  lotesHoje: number;
  /** O último lote FECHADO do setor hoje ("Lote 3 m fechado · novo lote 4 m"); `null` na Montagem ou sem nenhum. */
  loteAnterior: LoteAnterior | null;
  totais: {
    /** O mesmo número do `resumoAgora` (placas que contam). Sem registro = 0. */
    valor: number;
    porTipo: TotalPorTipo[];
    porTipoEMedida: TotalPorTipoEMedida[];
    primeiroEm: string | null;
    ultimoEm: string | null;
  };
  /** Últimos 50 registros de hoje, do mais novo para o mais antigo. */
  ultimosRegistros: RegistroRecente[];
  /** Só Montagem (mesas ativas, por número, configuradas ou não); `null` nos outros setores. */
  mesas: MesaDoSetor[] | null;
  /** Só Montagem (operadoras ativas, por nome); `null` nos outros setores. */
  operadoras: OperadoraDoSetor[] | null;
  /** Só Montagem: `v_montagem_dia` de hoje; `null` nos outros setores. */
  producaoMontagem: ProducaoDaMontagem[] | null;
  /** Só Teste & Embalagem; `null` nos outros setores. */
  estoque: EstoqueDoSetor | null;
};

// ---------------------------------------------------------------------------
// Montagem pura
// ---------------------------------------------------------------------------

export type LinhaDoDiaDoSetor = TotalPorTipoEMedida & { primeiroEm: Date; ultimoEm: Date };

export type DadosDoSetor = {
  setorId: SetorId;
  nome: string;
  dia: string;
  versao: number;
  config: ConfigDoSetor;
  jornada: (Omit<JornadaDeHoje, "abertaEm" | "fechadaEm"> & {
    abertaEm: Date | null;
    fechadaEm: Date | null;
  }) | null;
  lote: (Omit<LoteAberto, "abertoEm"> & { abertoEm: Date }) | null;
  lotesHoje: number;
  loteAnterior: (Omit<LoteAnterior, "fechadoEm"> & { fechadoEm: Date }) | null;
  linhasDoDia: readonly LinhaDoDiaDoSetor[];
  ultimos: readonly (Omit<RegistroRecente, "ocorridoEm"> & { ocorridoEm: Date })[];
  mesas:
    | readonly {
        id: string;
        numero: number;
        operadoraId: string | null;
        operadoraNome: string | null;
        medidaId: number | null;
        ultimoEm: Date | null;
        temBotao: boolean;
        botaoPorta: number | null;
      }[]
    | null;
  /** Operadoras ativas (só Montagem). */
  operadoras: readonly { id: string; nome: string }[] | null;
  /** Linhas de `v_montagem_dia` de hoje (só Montagem). */
  montagem: readonly (Omit<ProducaoDaMontagem, "ultimoEm"> & { ultimoEm: Date })[];
  /** Pausa aberta, fim da última pausa, última dispensa e limite (SCRUM-47). */
  atividade?: AtividadeDoSetor;
  /** Pausas de hoje (início, fim, planejada), para os tempos do dia. */
  pausasDoDia?: readonly PausaDoDia[];
  /** Σ pacotes e nº de movimentos por medida, e OP abertas (só Teste & Embalagem). */
  estoque: { porMedida: readonly { medidaId: number; pacotes: number; movimentos: number }[]; opsAbertas: number } | null;
};

export { versaoDoSetor };

export function montarEstado(d: DadosDoSetor, agora: Date): EstadoDoSetor {
  const bruto = valorDoSetor(d.setorId, d.linhasDoDia);
  const porTipo = new Map<TipoRegistro, TotalPorTipo>();
  for (const l of d.linhasDoDia) {
    const t = porTipo.get(l.tipo) ?? { tipo: l.tipo, quantidade: 0, placas: 0, ciclos: 0 };
    t.quantidade += l.quantidade;
    t.placas += l.placas;
    t.ciclos += l.ciclos;
    porTipo.set(l.tipo, t);
  }
  const tempos = (f: (l: LinhaDoDiaDoSetor) => number, pega: (...n: number[]) => number) =>
    d.linhasDoDia.length ? new Date(pega(...d.linhasDoDia.map(f))).toISOString() : null;
  const ultimoEm = tempos((l) => l.ultimoEm.getTime(), Math.max);

  const somaMontagem = (filtro: (l: DadosDoSetor["montagem"][number]) => boolean) =>
    d.montagem.filter(filtro).reduce((s, l) => s + l.placas, 0);

  const estadoParada = paradaDoSetor(d.setorId, {
    agora,
    fechado: Boolean(d.jornada?.fechadaEm),
    ultimoRegistroEm: ultimoEm ? new Date(ultimoEm) : null,
    atividade: d.atividade,
  });
  const { situacao, parada } = situacaoDaParada(estadoParada);
  const ultimoRegistroEm = ultimoEm ? new Date(ultimoEm) : null;
  const atividadeEm = ultimoRegistroEm
    ? ultimaAtividade({
        ultimoRegistroEm,
        fimUltimaPausa: d.atividade?.fimUltimaPausa ?? null,
        ultimaDispensa: d.atividade?.ultimaDispensa ?? null,
      })
    : null;
  const primeiroEm = tempos((l) => l.primeiroEm.getTime(), Math.min);

  return {
    setorId: d.setorId,
    nome: d.nome,
    dia: d.dia,
    versao: versaoComPrazo(versaoDoSetor(d.dia, d.versao), prazoDaParada(estadoParada)),
    atualizadoEm: agora.toISOString(),
    situacao,
    parada,
    atividade: {
      ultimoRegistroEm: ultimoEm,
      ultimaAtividadeEm: atividadeEm?.toISOString() ?? null,
      minutosLimite: d.atividade?.minutosLimite ?? d.config.minutosAvisoParada ?? 15,
    },
    tempos: primeiroEm
      ? temposDoDia(new Date(primeiroEm), d.jornada?.fechadaEm ?? agora, d.pausasDoDia ?? [])
      : null,
    config: d.config,
    jornada: d.jornada && {
      ...d.jornada,
      abertaEm: d.jornada.abertaEm?.toISOString() ?? null,
      fechadaEm: d.jornada.fechadaEm?.toISOString() ?? null,
    },
    lote: d.lote && { ...d.lote, abertoEm: d.lote.abertoEm.toISOString() },
    lotesHoje: d.lotesHoje,
    loteAnterior: d.loteAnterior && { ...d.loteAnterior, fechadoEm: d.loteAnterior.fechadoEm.toISOString() },
    totais: {
      valor: bruto === SEM_PRODUCAO ? 0 : bruto,
      porTipo: [...porTipo.values()],
      porTipoEMedida: d.linhasDoDia.map(({ tipo, medidaId, quantidade, placas, ciclos }) => ({
        tipo,
        medidaId,
        quantidade,
        placas,
        ciclos,
      })),
      primeiroEm,
      ultimoEm,
    },
    ultimosRegistros: d.ultimos.map((r) => ({ ...r, ocorridoEm: r.ocorridoEm.toISOString() })),
    mesas:
      d.mesas?.map((m) => ({
        ...m,
        quantidade: somaMontagem((l) => l.mesaId === m.id),
        quantidadeOperadora:
          m.operadoraId === null
            ? 0
            : somaMontagem((l) => l.mesaId === m.id && l.operadoraId === m.operadoraId),
        ultimoEm: m.ultimoEm?.toISOString() ?? null,
      })) ?? null,
    operadoras:
      d.operadoras?.map((o) => ({
        id: o.id,
        nome: o.nome,
        mesas: (d.mesas ?? [])
          .filter((m) => m.operadoraId === o.id)
          .map((m) => m.numero)
          .toSorted((a, b) => a - b),
      })) ?? null,
    producaoMontagem:
      d.setorId === "mon" ? d.montagem.map((l) => ({ ...l, ultimoEm: l.ultimoEm.toISOString() })) : null,
    estoque: d.estoque && {
      porMedida: d.config.medidas.map((m) => {
        const linha = d.estoque!.porMedida.find((e) => e.medidaId === m.id);
        return { medidaId: m.id, pacotes: linha && linha.movimentos > 0 ? linha.pacotes : null };
      }),
      opsAbertas: d.estoque.opsAbertas,
    },
  };
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

const ULTIMOS = 50;
const soma = (coluna: AnyColumn) =>
  sql<number>`coalesce(sum(${coluna}), 0)::int`.mapWith(Number);
const quando = (v: Date | string | null) => (v === null ? null : new Date(v));
const nada = <T>(valor: T) => Promise.resolve(valor);

/** Versão do setor (uma linha por chave primária). */
export async function lerVersaoDoSetor(setorId: SetorId, db: Leitor): Promise<number> {
  const [linha] = await db
    .select({ versao: setorEstado.versao })
    .from(setorEstado)
    .where(eq(setorEstado.setorId, setorId));
  return Number(linha?.versao ?? 0);
}

/** Estoque físico por medida (Σ pacotes, nº de movimentos) e OP abertas. */
/** OP em estado `aberta` ou `em_producao`, de qualquer medida (SCRUM-59). */
async function lerOpsAbertas(db: Leitor): Promise<number> {
  const [ops] = await db
    .select({ n: count() })
    .from(ordemProducao)
    .where(inArray(ordemProducao.estado, ["aberta", "em_producao"]));
  return Number(ops?.n ?? 0);
}

async function lerEstoque(db: Leitor): Promise<NonNullable<DadosDoSetor["estoque"]>> {
  const [porMedida, ops] = await Promise.all([
    db
      .select({
        medidaId: estoqueMovimento.medidaId,
        pacotes: soma(estoqueMovimento.pacotes),
        movimentos: count(),
      })
      .from(estoqueMovimento)
      .groupBy(estoqueMovimento.medidaId),
    lerOpsAbertas(db),
  ]);
  return {
    porMedida: porMedida.map((l) => ({ ...l, pacotes: Number(l.pacotes), movimentos: Number(l.movimentos) })),
    opsAbertas: ops,
  };
}

/** Mesas ativas com o último toque (ou pulso pendente) de hoje e o botão (só Montagem). */
async function lerMesas(dia: string, db: Leitor): Promise<NonNullable<DadosDoSetor["mesas"]>> {
  // O dia civil de São Paulo (sem horário de verão), em instantes, para usar o índice (mesa_id, ocorrido_em).
  const desde = new Date(`${dia}T00:00:00-03:00`);
  const ate = new Date(desde.getTime() + 24 * 60 * 60_000);
  const [mesas, ultimos, botoes, pendentes] = await Promise.all([
    db
      .select({
        id: mesa.id,
        numero: mesa.numero,
        operadoraId: mesa.operadoraId,
        operadoraNome: operadora.nome,
        medidaId: mesa.medidaId,
      })
      .from(mesa)
      .leftJoin(operadora, eq(operadora.id, mesa.operadoraId))
      .where(eq(mesa.ativa, true))
      .orderBy(mesa.numero),
    db
      .select({ mesaId: registroProducao.mesaId, em: max(registroProducao.ocorridoEm) })
      .from(registroProducao)
      .where(
        and(
          eq(registroProducao.setorId, "mon"),
          eq(registroProducao.dia, dia),
          eq(registroProducao.tipo, "mon_placa"),
          eq(registroProducao.natureza, "toque"),
          isNotNull(registroProducao.mesaId),
        ),
      )
      .groupBy(registroProducao.mesaId),
    db
      .select({ mesaId: botaoEsp32.mesaId, porta: botaoEsp32.porta })
      .from(botaoEsp32)
      .where(and(eq(botaoEsp32.ativo, true), isNotNull(botaoEsp32.mesaId))),
    db
      .select({ mesaId: pulsoEsp32.mesaId, em: max(pulsoEsp32.ocorridoEm) })
      .from(pulsoEsp32)
      .where(
        and(
          eq(pulsoEsp32.resultado, "mesa_pendente"),
          gte(pulsoEsp32.ocorridoEm, desde),
          lt(pulsoEsp32.ocorridoEm, ate),
          // Por igualdade de mesa, para usar o índice (a tabela cresce a cada aperto).
          inArray(pulsoEsp32.mesaId, db.select({ id: mesa.id }).from(mesa).where(eq(mesa.ativa, true))),
        ),
      )
      .groupBy(pulsoEsp32.mesaId),
  ]);
  return mesas.map((m) => {
    const botao = botoes.find((b) => b.mesaId === m.id);
    const toque = quando(ultimos.find((u) => u.mesaId === m.id)?.em ?? null);
    const pendente = quando(pendentes.find((u) => u.mesaId === m.id)?.em ?? null);
    return {
      ...m,
      ultimoEm: pendente && (!toque || pendente > toque) ? pendente : toque,
      temBotao: Boolean(botao),
      botaoPorta: botao?.porta ?? null,
    };
  });
}

export async function lerDadosDoSetor(
  setorId: SetorId,
  dia: string,
  versao: number,
  config: ConfigDoSetor,
  db: Leitor,
): Promise<DadosDoSetor> {
  const ehMontagem = setorId === "mon";
  const [nomes, jornadas, lotes, linhas, ultimos, mesas, operadoras, montagem, lotesHoje, atividade, estoque, anteriores, pausas] =
    await Promise.all([
      db.select({ nome: setor.nome }).from(setor).where(eq(setor.id, setorId)),
      db
        .select({
          id: jornada.id,
          abertaEm: jornada.abertaEm,
          fechadaEm: jornada.fechadaEm,
          fechamento: jornada.fechamento,
          fechadaComZero: jornada.fechadaComZero,
          semHorario: jornada.semHorario,
        })
        .from(jornada)
        .where(and(eq(jornada.setorId, setorId), eq(jornada.dia, dia))),
      ehMontagem
        ? nada([])
        : db
            .select({
              id: lote.id,
              dia: lote.dia,
              medidaId: lote.medidaId,
              sequencia: lote.sequencia,
              abertoEm: lote.abertoEm,
            })
            .from(lote)
            .where(and(eq(lote.setorId, setorId), isNull(lote.fechadoEm))),
      db
        .select({
          tipo: vProducaoDia.tipo,
          medidaId: vProducaoDia.medidaId,
          quantidade: vProducaoDia.quantidade,
          placas: vProducaoDia.placas,
          ciclos: vProducaoDia.ciclos,
          primeiroEm: vProducaoDia.primeiroEm,
          ultimoEm: vProducaoDia.ultimoEm,
        })
        .from(vProducaoDia)
        .where(and(eq(vProducaoDia.setorId, setorId), eq(vProducaoDia.dia, dia))),
      db
        .select({
          id: registroProducao.id,
          tipo: registroProducao.tipo,
          natureza: registroProducao.natureza,
          quantidade: registroProducao.quantidade,
          placas: registroProducao.placas,
          ciclos: registroProducao.ciclos,
          medidaId: registroProducao.medidaId,
          loteId: registroProducao.loteId,
          mesaId: registroProducao.mesaId,
          operadoraId: registroProducao.operadoraId,
          origem: registroProducao.origem,
          estornaId: registroProducao.estornaId,
          ocorridoEm: registroProducao.ocorridoEm,
        })
        .from(registroProducao)
        .where(and(eq(registroProducao.setorId, setorId), eq(registroProducao.dia, dia)))
        .orderBy(desc(registroProducao.ocorridoEm), desc(registroProducao.recebidoEm))
        .limit(ULTIMOS),
      ehMontagem ? lerMesas(dia, db) : nada(null),
      ehMontagem
        ? db
            .select({ id: operadora.id, nome: operadora.nome })
            .from(operadora)
            .where(eq(operadora.ativa, true))
            .orderBy(operadora.nome)
        : nada(null),
      ehMontagem
        ? db
            .select({
              mesaId: vMontagemDia.mesaId,
              operadoraId: vMontagemDia.operadoraId,
              operadoraNome: operadora.nome,
              medidaId: vMontagemDia.medidaId,
              placas: vMontagemDia.placas,
              ultimoEm: vMontagemDia.ultimoEm,
            })
            .from(vMontagemDia)
            .leftJoin(operadora, eq(operadora.id, vMontagemDia.operadoraId))
            .where(eq(vMontagemDia.dia, dia))
        : nada([]),
      ehMontagem
        ? nada([{ n: 0 }])
        : db
            .select({ n: count() })
            .from(lote)
            .where(and(eq(lote.setorId, setorId), eq(lote.dia, dia))),
      lerAtividade(dia, db, [setorId]),
      setorId === "tes" ? lerEstoque(db) : nada(null),
      ehMontagem
        ? nada([])
        : db
            .select({
              id: lote.id,
              medidaId: lote.medidaId,
              sequencia: lote.sequencia,
              fechadoEm: lote.fechadoEm,
              motivo: lote.motivoFechamento,
            })
            .from(lote)
            .where(and(eq(lote.setorId, setorId), eq(lote.dia, dia), isNotNull(lote.fechadoEm)))
            .orderBy(desc(lote.fechadoEm), desc(lote.sequencia))
            .limit(1),
      db
        .select({ inicio: pausa.inicio, fim: pausa.fim, planejada: pausa.planejada })
        .from(pausa)
        .where(and(eq(pausa.setorId, setorId), eq(pausa.dia, dia))),
    ]);
  const anterior = anteriores[0] ?? null;

  // Totais do lote: só se há lote aberto (uma consulta a mais, pelo índice de lote_id).
  const aberto = lotes[0] ?? null;
  const totaisDoLote = aberto
    ? await db
        .select({
          tipo: registroProducao.tipo,
          quantidade: soma(registroProducao.quantidade),
          placas: soma(registroProducao.placas),
          ciclos: soma(registroProducao.ciclos),
        })
        .from(registroProducao)
        .where(eq(registroProducao.loteId, aberto.id))
        .groupBy(registroProducao.tipo)
    : [];

  const j = jornadas[0] ?? null;
  return {
    setorId,
    nome: nomes[0]?.nome ?? setorId,
    dia,
    versao,
    config,
    jornada: j && { ...j, abertaEm: quando(j.abertaEm), fechadaEm: quando(j.fechadaEm) },
    lote: aberto && {
      ...aberto,
      abertoEm: new Date(aberto.abertoEm),
      totais: totaisDoLote,
    },
    lotesHoje: Number(lotesHoje[0]?.n ?? 0),
    loteAnterior:
      anterior && anterior.fechadoEm && anterior.motivo
        ? {
            id: anterior.id,
            medidaId: anterior.medidaId,
            sequencia: anterior.sequencia,
            fechadoEm: new Date(anterior.fechadoEm),
            motivo: anterior.motivo,
          }
        : null,
    linhasDoDia: linhas.map((l) => ({
      ...l,
      quantidade: Number(l.quantidade),
      placas: Number(l.placas),
      ciclos: Number(l.ciclos),
      primeiroEm: new Date(l.primeiroEm),
      ultimoEm: new Date(l.ultimoEm),
    })),
    ultimos: ultimos.map((r) => ({ ...r, ocorridoEm: new Date(r.ocorridoEm) })),
    mesas,
    operadoras,
    montagem: montagem.map((l) => ({ ...l, placas: Number(l.placas), ultimoEm: new Date(l.ultimoEm) })),
    atividade: atividade[setorId],
    pausasDoDia: pausas.map((p) => ({ inicio: new Date(p.inicio), fim: quando(p.fim), planejada: p.planejada })),
    estoque,
  };
}

/** Opções da leitura: os testes passam o PGlite e a configuração (sem o cache do Next). */
export type OpcoesEstado = {
  agora?: Date;
  db?: Leitor;
  config?: (setorId: SetorId, dia: string) => Promise<ConfigDoSetor>;
};

/**
 * Para o polling do tablet: com `v` igual à versão atual (e o prazo dela, se houver, ainda por vir)
 * devolve `{ mudou: false }` depois de ler só `setor_estado`; senão, o estado inteiro.
 */
export async function estadoDoSetorSeMudou(
  setorId: SetorId,
  v: string | null | undefined,
  { agora = new Date(), db = dbLeitura(), config = configDoSetor }: OpcoesEstado = {},
): Promise<EstadoDoSetor | SemMudanca> {
  const dia = diaDe(agora);
  // A meta (vigência nova pelo RH) e as OP abertas mudam sem subir a versão do setor: entram numa
  // assinatura no fim da versão, lidas a cada consulta (duas consultas pequenas), e a meta sai daqui,
  // não da configuração em cache (SCRUM-52 CA2, SCRUM-59 CA4).
  const [versao, metas, ops] = await Promise.all([
    lerVersaoDoSetor(setorId, db),
    lerMetasDoDia(dia, db, [setorId]),
    setorId === "tes" ? lerOpsAbertas(db) : Promise.resolve(null),
  ]);
  const meta = metas[setorId] ?? META_DO_DIA_PADRAO;
  const assinatura = assinaturaDoEstado(meta, ops);
  const [vBase, vAssinatura] = separarAssinatura(v);
  if (vAssinatura === assinatura && versaoAindaVale(vBase, versaoDoSetor(dia, versao), agora)) return { mudou: false };
  const cfg = { ...(await config(setorId, dia)), meta };
  const estado = montarEstado(await lerDadosDoSetor(setorId, dia, versao, cfg, db), agora);
  return { ...estado, versao: `${estado.versao}~${assinatura}` };
}

/** `m<meta>` e, no Teste, `o<OP abertas>`: o que muda a tela sem subir `setor_estado.versao`. */
export function assinaturaDoEstado(meta: number, opsAbertas: number | null): string {
  return opsAbertas === null ? `m${meta}` : `m${meta}o${opsAbertas}`;
}

/** `dia:n[:prazo]~assinatura` → [`dia:n[:prazo]`, assinatura]; sem `~`, assinatura nula. */
export function separarAssinatura(v: string | null | undefined): [string | null, string | null] {
  if (!v) return [null, null];
  const i = v.lastIndexOf("~");
  return i < 0 ? [v, null] : [v.slice(0, i), v.slice(i + 1)];
}

/** Estado do setor agora ("hoje" = dia civil em America/Sao_Paulo). */
export async function estadoDoSetor(
  setorId: SetorId,
  opcoes: OpcoesEstado = {},
): Promise<EstadoDoSetor> {
  return (await estadoDoSetorSeMudou(setorId, null, opcoes)) as EstadoDoSetor;
}

/**
 * O estado do setor lido uma vez por requisição: a casca (pílula da barra) e o miolo da tela pedem o mesmo.
 * Só de Server Component (`cache` do React vale dentro de uma renderização).
 */
export const estadoDoSetorDaRequisicao = cache((setorId: SetorId) => estadoDoSetor(setorId));
