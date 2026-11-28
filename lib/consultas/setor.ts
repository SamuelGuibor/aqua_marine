// Estado do setor para o tablet (SCRUM-39): configuração, jornada de hoje, lote aberto com totais,
// totais do dia por tipo, últimos 50 registros e, na Montagem, as mesas. Só de servidor.
// "Hoje" não é cacheado (leitura direta); só a configuração (`configDoSetor`) usa `use cache`.
// Não confere o tablet: quem chama (a rota `/api/tablet/estado`) é que confere.
//
// `montarEstado` é pura (recebe as linhas lidas e o "agora"); `lerDadosDoSetor` lê o banco.
import { type AnyColumn, and, desc, eq, isNull, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { dbLeitura } from "../db/cliente";
import {
  jornada,
  lote,
  medida,
  mesa,
  operadora,
  registroProducao,
  setor,
  setorConfig,
  setorEstado,
  vMontagemDia,
  vProducaoDia,
} from "../db/schema";
import {
  SEM_PRODUCAO,
  type TipoRegistro,
  valorDoSetor,
} from "../dominio/producao";
import type { SetorId } from "../dominio/tablets";
import { versaoDoSetor } from "../dominio/setor-estado";
import { diaDe } from "../dominio/tempo";
import {
  type Leitor,
  type SemMudanca,
  type SituacaoSetor,
  metaDoDia,
  situacaoDoSetor,
} from "./agora";

// ---------------------------------------------------------------------------
// Configuração (cacheada)
// ---------------------------------------------------------------------------

export type MedidaDaConfig = { id: number; comprimentoM: number; areaM2: number; ordem: number };

export type ConfigDoSetor = {
  setorId: SetorId;
  /** Meta do dia (270 fixo até o SCRUM-51, de `metaDoDia`). */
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
};

/** Leitura da configuração, sem cache (os testes chamam esta). */
export async function lerConfigDoSetor(
  setorId: SetorId,
  dia: string,
  db: Leitor,
): Promise<ConfigDoSetor> {
  const [configs, medidas] = await Promise.all([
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
  ]);
  const c = configs[0];
  return {
    setorId,
    meta: metaDoDia(setorId, dia),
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
  };
}

/**
 * Configuração do setor, em cache por horas. Invalidada por `config:metas` e `config:medidas`.
 * Não lê `cookies()`: setor e dia entram como argumento (o dia, para a meta por vigência do SCRUM-51).
 */
export async function configDoSetor(setorId: SetorId, dia: string): Promise<ConfigDoSetor> {
  "use cache";
  cacheLife("hours");
  cacheTag("config:metas", "config:medidas");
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
};

export type EstadoDoSetor = {
  setorId: SetorId;
  nome: string;
  dia: string;
  /** `AAAA-MM-DD:versao` (`setor_estado.versao`); o dia entra para a virada da meia-noite. */
  versao: string;
  /** Hora do servidor (ISO). */
  atualizadoEm: string;
  situacao: SituacaoSetor;
  config: ConfigDoSetor;
  jornada: JornadaDeHoje | null;
  /** Só Injetora e Teste & Embalagem; `null` na Montagem ou sem lote aberto. */
  lote: LoteAberto | null;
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
  /** Só Montagem (mesas ativas, por número); `null` nos outros setores. */
  mesas: MesaDoSetor[] | null;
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
  linhasDoDia: readonly LinhaDoDiaDoSetor[];
  ultimos: readonly (Omit<RegistroRecente, "ocorridoEm"> & { ocorridoEm: Date })[];
  mesas:
    | readonly {
        id: string;
        numero: number;
        operadoraId: string | null;
        operadoraNome: string | null;
        medidaId: number | null;
      }[]
    | null;
  /** Linhas de `v_montagem_dia` de hoje (só Montagem). */
  montagem: readonly { mesaId: string | null; operadoraId: string | null; placas: number }[];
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

  const somaMontagem = (filtro: (l: DadosDoSetor["montagem"][number]) => boolean) =>
    d.montagem.filter(filtro).reduce((s, l) => s + l.placas, 0);

  return {
    setorId: d.setorId,
    nome: d.nome,
    dia: d.dia,
    versao: versaoDoSetor(d.dia, d.versao),
    atualizadoEm: agora.toISOString(),
    situacao: situacaoDoSetor(d.linhasDoDia.length > 0, d.jornada),
    config: d.config,
    jornada: d.jornada && {
      ...d.jornada,
      abertaEm: d.jornada.abertaEm?.toISOString() ?? null,
      fechadaEm: d.jornada.fechadaEm?.toISOString() ?? null,
    },
    lote: d.lote && { ...d.lote, abertoEm: d.lote.abertoEm.toISOString() },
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
      primeiroEm: tempos((l) => l.primeiroEm.getTime(), Math.min),
      ultimoEm: tempos((l) => l.ultimoEm.getTime(), Math.max),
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
      })) ?? null,
  };
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

const ULTIMOS = 50;
const soma = (coluna: AnyColumn) =>
  sql<number>`coalesce(sum(${coluna}), 0)::int`.mapWith(Number);
const quando = (v: Date | string | null) => (v === null ? null : new Date(v));

/** Versão do setor (uma linha por chave primária). */
export async function lerVersaoDoSetor(setorId: SetorId, db: Leitor): Promise<number> {
  const [linha] = await db
    .select({ versao: setorEstado.versao })
    .from(setorEstado)
    .where(eq(setorEstado.setorId, setorId));
  return Number(linha?.versao ?? 0);
}

export async function lerDadosDoSetor(
  setorId: SetorId,
  dia: string,
  versao: number,
  config: ConfigDoSetor,
  db: Leitor,
): Promise<DadosDoSetor> {
  const ehMontagem = setorId === "mon";
  const [nomes, jornadas, lotes, linhas, ultimos, mesas, montagem] = await Promise.all([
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
      ? Promise.resolve([])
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
    ehMontagem
      ? db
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
          .orderBy(mesa.numero)
      : Promise.resolve(null),
    ehMontagem
      ? db
          .select({
            mesaId: vMontagemDia.mesaId,
            operadoraId: vMontagemDia.operadoraId,
            placas: vMontagemDia.placas,
          })
          .from(vMontagemDia)
          .where(eq(vMontagemDia.dia, dia))
      : Promise.resolve([]),
  ]);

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
    montagem: montagem.map((l) => ({ ...l, placas: Number(l.placas) })),
  };
}

/** Opções da leitura: os testes passam o PGlite e a configuração (sem o cache do Next). */
export type OpcoesEstado = {
  agora?: Date;
  db?: Leitor;
  config?: (setorId: SetorId, dia: string) => Promise<ConfigDoSetor>;
};

/**
 * Para o polling do tablet: com `v` igual à versão atual devolve `{ mudou: false }` depois de
 * ler só `setor_estado`; senão, o estado inteiro.
 */
export async function estadoDoSetorSeMudou(
  setorId: SetorId,
  v: string | null | undefined,
  { agora = new Date(), db = dbLeitura(), config = configDoSetor }: OpcoesEstado = {},
): Promise<EstadoDoSetor | SemMudanca> {
  const dia = diaDe(agora);
  const versao = await lerVersaoDoSetor(setorId, db);
  if (v && v === versaoDoSetor(dia, versao)) return { mudou: false };
  const dados = await lerDadosDoSetor(setorId, dia, versao, await config(setorId, dia), db);
  return montarEstado(dados, agora);
}

/** Estado do setor agora ("hoje" = dia civil em America/Sao_Paulo). */
export async function estadoDoSetor(
  setorId: SetorId,
  opcoes: OpcoesEstado = {},
): Promise<EstadoDoSetor> {
  return (await estadoDoSetorSeMudou(setorId, null, opcoes)) as EstadoDoSetor;
}
