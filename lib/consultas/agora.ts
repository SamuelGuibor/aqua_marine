// Leitura única do "agora" (SCRUM-39): os 3 setores com valor do dia, meta, %, falta/acima, ritmo,
// "Bate a meta", quebra por medida, primeiro/último registro, situação (com a parada do SCRUM-47) e versão.
// Sem `use cache`: hoje é lido direto do banco, a cada chamada. Só de servidor. Não confere sessão:
// quem chama (a rota `/api/agora` ou a página, atrás de <Suspense>) é que confere.
//
// A montagem do resumo (`montarResumo`) é pura: recebe as linhas lidas e o "agora". A leitura do
// banco fica em `lerDadosDoAgora`, para os testes usarem o PGlite.
import { and, eq, gte, inArray, isNull, lte, max } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { dbLeitura } from "../db/cliente";
import type * as schema from "../db/schema";
import {
  avisoDispensado,
  jornada,
  medida,
  metaSetor,
  pausa,
  pausaCategoria,
  setor,
  setorConfig,
  setorEstado,
  vProducaoDia,
} from "../db/schema";
import { bateMeta, faltam, META_DO_DIA_PADRAO, metaVigente, pctBarra, pctMeta, ritmo } from "../dominio/metas";
import { detectarParada, type EstadoParada, MINUTOS_AVISO_PADRAO, type PausaAberta } from "../dominio/pausas";
import {
  type LinhaProducao,
  SEM_PRODUCAO,
  TIPOS_QUE_CONTAM,
  type TipoRegistro,
  UNIDADE,
  valorDoSetor,
} from "../dominio/producao";
import { versaoAindaVale, versaoComPrazo } from "../dominio/setor-estado";
import type { SetorId } from "../dominio/tablets";
import { diaDe } from "../dominio/tempo";

/** O que a leitura usa do banco: o `dbLeitura()` do Neon ou o PGlite dos testes. */
export type Leitor = Pick<PgDatabase<PgQueryResultHKT, typeof schema>, "select">;

/** Ordem fixa das telas: Injetora, Montagem, Teste & Embalagem. */
export const ORDEM_SETORES: readonly SetorId[] = ["inj", "mon", "tes"];

const NOME_PADRAO: Record<SetorId, string> = {
  inj: "Injetora",
  mon: "Montagem",
  tes: "Teste & Embalagem",
};

export { META_DO_DIA_PADRAO };

/** Metas do dia por setor, lidas de `meta_setor` por vigência (`lerMetasDoDia`). */
export type MetasDoDia = Readonly<Partial<Record<SetorId, number>>>;

/** Meta do dia do setor (SCRUM-51): a lida por vigência; setor sem linha vigente = 270. */
export function metaDoDia(setorId: SetorId, metas: MetasDoDia): number {
  return metas[setorId] ?? META_DO_DIA_PADRAO;
}

// ---------------------------------------------------------------------------
// Tipos (contrato com as telas: `.card/plano.md`, "Contratos entre as frentes")
// ---------------------------------------------------------------------------

/** `fechado` > `pausado` > `parado_sem_motivo` > `sem_producao` / `rodando` (`detectarParada`). */
export type SituacaoSetor =
  | "rodando"
  | "sem_producao"
  | "fechado"
  | "pausado"
  | "parado_sem_motivo";

/**
 * O setor parado agora. Os minutos correm no aparelho, a partir de `desde` e de `atualizadoEm`.
 * - `pausado`: pausa aberta; `desde` = início da pausa; `categoria` "Sem motivo" quando a pausa não tem.
 * - `parado_sem_motivo`: `desde` = última atividade (último registro de hoje, fim da última pausa ou
 *   "Não parou"); `avisoEm` = desde + `minutosLimite` (`setor_config.minutos_aviso_parada`).
 */
export type ParadaDoSetor =
  | {
      tipo: "pausado";
      /** `pausa.id` da pausa aberta (o `Retomar` do tablet encerra esta). */
      id?: string;
      categoria: string;
      motivo: string | null;
      desde: string;
      planejada: boolean;
    }
  | { tipo: "parado_sem_motivo"; desde: string; avisoEm: string; minutosLimite: number };

export type ProducaoPorMedida = {
  medidaId: number;
  /** 2, 3, 4 ou 5 (m); `null` se a medida não está no cadastro. */
  comprimentoM: number | null;
  /** Placas que contam para a unidade do setor, nesta medida. */
  placas: number;
};

export type ResumoSetor = {
  setorId: SetorId;
  nome: string;
  /** "boas" | "montadas" | "embaladas". */
  unidade: string;
  /** Placas boas (inj), montadas (mon) ou embaladas (tes) hoje. Sem registro = 0. */
  valor: number;
  /** Meta do dia por vigência (`meta_setor`). */
  meta: number;
  /** % da meta sem trava (143). */
  pct: number | null;
  /** % da barra, travado em 100. */
  pctBarra: number | null;
  /** Um dos dois é preenchido: `faltam` abaixo da meta, `acima` na meta ou acima (Acima +0). */
  faltam: number | null;
  acima: number | null;
  /** Placas por hora desde o primeiro registro do dia; `null` sem produção. */
  ritmo: number | null;
  /** "Bate a meta": `HH:MM` (fuso da fábrica), `batida` ou `—` (sem ritmo, fechado ou depois da meia-noite). */
  previsao: string;
  situacao: SituacaoSetor;
  /** Categoria da pausa aberta (`pausado`); `null` nas outras situações. */
  pausaCategoria: string | null;
  /** `desde` da parada sem motivo (ISO); `null` nas outras situações. */
  paradoDesde: string | null;
  /** `null` quando não está `pausado` nem `parado_sem_motivo`. */
  parada: ParadaDoSetor | null;
  /** `setor_estado.versao` do setor. */
  versao: number;
  /** Só medidas com placas que contam, na ordem do cadastro. */
  porMedida: ProducaoPorMedida[];
  /** Primeiro e último registro do dia (qualquer tipo), ISO. */
  primeiroEm: string | null;
  ultimoEm: string | null;
};

export type ResumoAgora = {
  setores: ResumoSetor[];
  /** Hora do servidor (ISO). Base para os minutos correndo no aparelho. */
  atualizadoEm: string;
  /**
   * `AAAA-MM-DD:vInj.vMon.vTes`, com `:<ms>` (prazo) quando algum setor rodando vira parado sozinho nesse
   * instante (`versaoComPrazo`). O dia entra para a virada da meia-noite zerar a tela. Opaca para o cliente.
   */
  versao: string;
  /** Dia civil em America/Sao_Paulo (`AAAA-MM-DD`). */
  dia: string;
};

/** Resposta quando o `?v=` é igual à versão atual. */
export type SemMudanca = { mudou: false };

// ---------------------------------------------------------------------------
// Contas puras
// ---------------------------------------------------------------------------

/** Versão agregada (sem prazo): dia + as 3 versões na ordem das telas. */
export function versaoAgregada(dia: string, versoes: Readonly<Partial<Record<SetorId, number>>>): string {
  return `${dia}:${ORDEM_SETORES.map((s) => versoes[s] ?? 0).join(".")}`;
}

/** O primeiro prazo (o mais cedo), ou `null`. */
export const primeiroPrazo = (prazos: readonly (Date | null)[]): Date | null =>
  prazos.reduce<Date | null>((m, p) => (p && (!m || p.getTime() < m.getTime()) ? p : m), null);

/** Jornada como o resumo precisa. */
export type JornadaDoDia = { fechadaEm: Date | null };

/** O que a parada usa do banco, por setor (`lerAtividade`). O último registro vem das linhas do dia. */
export type AtividadeDoSetor = {
  pausaAberta: PausaAberta | null;
  fimUltimaPausa: Date | null;
  ultimaDispensa: Date | null;
  minutosLimite: number;
};

/** A parada do setor com a atividade lida (sem linha: sem pausa, sem dispensa, limite padrão). */
export function paradaDoSetor(
  setorId: SetorId,
  a: { agora: Date; fechado: boolean; ultimoRegistroEm: Date | null; atividade: AtividadeDoSetor | undefined },
): EstadoParada {
  return detectarParada({
    agora: a.agora,
    fechado: a.fechado,
    ultimoRegistroEm: a.ultimoRegistroEm,
    pausaAberta: a.atividade?.pausaAberta ?? null,
    fimUltimaPausa: a.atividade?.fimUltimaPausa ?? null,
    ultimaDispensa: a.atividade?.ultimaDispensa ?? null,
    minutosLimite: a.atividade?.minutosLimite ?? MINUTOS_AVISO_PADRAO[setorId],
  });
}

/** Situação, parada e os campos curtos (`pausaCategoria`, `paradoDesde`) a partir de `detectarParada`. */
export function situacaoDaParada(p: EstadoParada): {
  situacao: SituacaoSetor;
  parada: ParadaDoSetor | null;
  pausaCategoria: string | null;
  paradoDesde: string | null;
} {
  switch (p.tipo) {
    case "pausado":
      return {
        situacao: "pausado",
        parada: {
          tipo: "pausado",
          ...(p.id ? { id: p.id } : {}),
          categoria: p.categoria,
          motivo: p.motivo,
          desde: p.desde.toISOString(),
          planejada: p.planejada,
        },
        pausaCategoria: p.categoria,
        paradoDesde: null,
      };
    case "parado_sem_motivo":
      return {
        situacao: "parado_sem_motivo",
        parada: {
          tipo: "parado_sem_motivo",
          desde: p.desde.toISOString(),
          avisoEm: p.avisoEm.toISOString(),
          minutosLimite: p.minutosLimite,
        },
        pausaCategoria: null,
        paradoDesde: p.desde.toISOString(),
      };
    default:
      return { situacao: p.tipo, parada: null, pausaCategoria: null, paradoDesde: null };
  }
}

/** Quando a situação muda sozinha: só o setor rodando, no `avisoEm`. */
export const prazoDaParada = (p: EstadoParada): Date | null => (p.tipo === "rodando" ? p.avisoEm : null);

/**
 * "Bate a meta" com a regra do card: a hora calculada por `bateMeta`; se ela cair depois da
 * meia-noite (outro dia na fábrica), `—`.
 */
export function previsaoDoDia(agora: Date, falta: number, ritmoPorHora: number | null): string {
  if (falta > 0 && ritmoPorHora !== null && ritmoPorHora > 0) {
    const quando = new Date(agora.getTime() + (falta / ritmoPorHora) * 3_600_000);
    if (diaDe(quando) !== diaDe(agora)) return "—";
  }
  return bateMeta(agora, falta, ritmoPorHora);
}

/** Linha de `v_producao_dia` de hoje, de qualquer setor. */
export type LinhaProducaoDoDia = LinhaProducao & {
  setorId: string;
  primeiroEm: Date;
  ultimoEm: Date;
};

export type DadosDoAgora = {
  dia: string;
  /** Nome de cada setor (tabela `setor`); faltando, usa o nome padrão. */
  nomes: Readonly<Partial<Record<SetorId, string>>>;
  versoes: Readonly<Partial<Record<SetorId, number>>>;
  producao: readonly LinhaProducaoDoDia[];
  jornadas: readonly (JornadaDoDia & { setorId: string })[];
  medidas: readonly { id: number; comprimentoM: number; ordem: number }[];
  /** Meta do dia por vigência (`meta_setor`); setor sem linha = 270. */
  metas: MetasDoDia;
  /** Pausa aberta, fim da última pausa, última dispensa e limite do aviso (SCRUM-47). */
  atividade: Readonly<Partial<Record<SetorId, AtividadeDoSetor>>>;
};

const minutosEntre = (de: Date, ate: Date) => (ate.getTime() - de.getTime()) / 60_000;

/** Resumo de um setor e a hora em que ele vira parado sozinho (se estiver rodando). */
function resumoComPrazo(
  setorId: SetorId,
  dados: DadosDoAgora,
  agora: Date,
): { resumo: ResumoSetor; prazo: Date | null } {
  const linhas = dados.producao.filter((l) => l.setorId === setorId);
  const jornadaHoje = dados.jornadas.find((j) => j.setorId === setorId) ?? null;
  const bruto = valorDoSetor(setorId, linhas);
  const valor = bruto === SEM_PRODUCAO ? 0 : bruto;
  const meta = metaDoDia(setorId, dados.metas);

  const primeiro = linhas.length
    ? new Date(Math.min(...linhas.map((l) => l.primeiroEm.getTime())))
    : null;
  const ultimo = linhas.length
    ? new Date(Math.max(...linhas.map((l) => l.ultimoEm.getTime())))
    : null;

  const estadoParada = paradaDoSetor(setorId, {
    agora,
    fechado: Boolean(jornadaHoje?.fechadaEm),
    ultimoRegistroEm: ultimo,
    atividade: dados.atividade[setorId],
  });
  const { situacao, parada, pausaCategoria, paradoDesde } = situacaoDaParada(estadoParada);

  // Ritmo: valor ÷ horas desde o primeiro registro (pausas descontadas no SCRUM-47).
  // Dia fechado para de correr no fechamento.
  const fim = situacao === "fechado" ? (jornadaHoje?.fechadaEm ?? agora) : agora;
  const porHora = primeiro ? ritmo(valor, minutosEntre(primeiro, fim)) : null;

  const conta = faltam(valor, meta);
  const falta = "faltam" in conta ? conta.faltam : 0;
  // Fechado sem bater a meta não tem mais previsão.
  const previsao =
    situacao === "fechado" ? bateMeta(fim, falta, null) : previsaoDoDia(agora, falta, porHora);

  const contam: readonly TipoRegistro[] = TIPOS_QUE_CONTAM[setorId];
  const porMedida: ProducaoPorMedida[] = dados.medidas
    .toSorted((a, b) => a.ordem - b.ordem)
    .map((m) => ({
      medidaId: m.id,
      comprimentoM: m.comprimentoM,
      placas: linhas
        .filter((l) => l.medidaId === m.id && contam.includes(l.tipo))
        .reduce((s, l) => s + l.placas, 0),
    }));
  // Medida que tem produção mas não está no cadastro (não deveria acontecer): entra no fim.
  const conhecidas = new Set(dados.medidas.map((m) => m.id));
  for (const l of linhas) {
    if (conhecidas.has(l.medidaId) || !contam.includes(l.tipo)) continue;
    const item = porMedida.find((p) => p.medidaId === l.medidaId);
    if (item) item.placas += l.placas;
    else porMedida.push({ medidaId: l.medidaId, comprimentoM: null, placas: l.placas });
  }

  const resumo: ResumoSetor = {
    setorId,
    nome: dados.nomes[setorId] ?? NOME_PADRAO[setorId],
    unidade: UNIDADE[setorId],
    valor,
    meta,
    pct: pctMeta(valor, meta),
    pctBarra: pctBarra(valor, meta),
    faltam: "faltam" in conta ? conta.faltam : null,
    acima: "acima" in conta ? conta.acima : null,
    ritmo: porHora,
    previsao,
    situacao,
    pausaCategoria,
    paradoDesde,
    parada,
    versao: dados.versoes[setorId] ?? 0,
    porMedida: porMedida.filter((p) => p.placas !== 0),
    primeiroEm: primeiro?.toISOString() ?? null,
    ultimoEm: ultimo?.toISOString() ?? null,
  };
  return { resumo, prazo: prazoDaParada(estadoParada) };
}

/** Resumo de um setor a partir das linhas de hoje dele. */
export function montarResumoSetor(setorId: SetorId, dados: DadosDoAgora, agora: Date): ResumoSetor {
  return resumoComPrazo(setorId, dados, agora).resumo;
}

/** O resumo dos 3 setores, na ordem das telas. Puro. */
export function montarResumo(dados: DadosDoAgora, agora: Date): ResumoAgora {
  const porSetor = ORDEM_SETORES.map((s) => resumoComPrazo(s, dados, agora));
  const base = versaoAgregada(dados.dia, dados.versoes);
  return {
    setores: porSetor.map((p) => p.resumo),
    atualizadoEm: agora.toISOString(),
    versao: versaoComPrazo(base, primeiroPrazo(porSetor.map((p) => p.prazo))),
    dia: dados.dia,
  };
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

const ehSetor = (id: string): id is SetorId => (ORDEM_SETORES as readonly string[]).includes(id);

/** 00:00 do dia em São Paulo (a fábrica não tem horário de verão desde 2019). */
const inicioDoDia = (dia: string) => new Date(`${dia}T00:00:00-03:00`);

const quando = (v: Date | string | null | undefined) => (v === null || v === undefined ? null : new Date(v));

/** `setor_estado.versao` dos 3 setores: três linhas por chave primária. */
export async function lerVersoes(db: Leitor): Promise<Partial<Record<SetorId, number>>> {
  const linhas = await db
    .select({ setorId: setorEstado.setorId, versao: setorEstado.versao })
    .from(setorEstado)
    .where(inArray(setorEstado.setorId, [...ORDEM_SETORES]));
  const versoes: Partial<Record<SetorId, number>> = {};
  for (const l of linhas) if (ehSetor(l.setorId)) versoes[l.setorId] = Number(l.versao);
  return versoes;
}

/** Metas do dia por vigência (SCRUM-51): para cada setor, a linha de maior `vigente_de` ≤ dia. */
export async function lerMetasDoDia(
  dia: string,
  db: Leitor,
  setores: readonly SetorId[] = ORDEM_SETORES,
): Promise<MetasDoDia> {
  const linhas = await db
    .select({ setorId: metaSetor.setorId, placasDia: metaSetor.placasDia, vigenteDe: metaSetor.vigenteDe })
    .from(metaSetor)
    .where(and(inArray(metaSetor.setorId, [...setores]), lte(metaSetor.vigenteDe, dia)));
  const metas: Partial<Record<SetorId, number>> = {};
  for (const s of setores) metas[s] = metaVigente(linhas, s, dia);
  return metas;
}

/**
 * O que a parada precisa, por setor: a pausa aberta (com o nome da categoria), o fim da última pausa e
 * a última dispensa do aviso (só de hoje em diante importam: sem registro hoje não há parada) e o limite
 * do aviso (`setor_config.minutos_aviso_parada`).
 */
export async function lerAtividade(
  dia: string,
  db: Leitor,
  setores: readonly SetorId[] = ORDEM_SETORES,
): Promise<Partial<Record<SetorId, AtividadeDoSetor>>> {
  const desde = inicioDoDia(dia);
  const lista = [...setores];
  const [abertas, fins, dispensas, configs] = await Promise.all([
    db
      .select({
        id: pausa.id,
        setorId: pausa.setorId,
        inicio: pausa.inicio,
        motivo: pausa.motivoTexto,
        planejada: pausa.planejada,
        categoria: pausaCategoria.nome,
      })
      .from(pausa)
      .leftJoin(pausaCategoria, eq(pausaCategoria.id, pausa.categoriaId))
      .where(and(inArray(pausa.setorId, lista), isNull(pausa.fim))),
    db
      .select({ setorId: pausa.setorId, fim: max(pausa.fim) })
      .from(pausa)
      .where(and(inArray(pausa.setorId, lista), gte(pausa.fim, desde)))
      .groupBy(pausa.setorId),
    db
      .select({ setorId: avisoDispensado.setorId, em: max(avisoDispensado.dispensadoEm) })
      .from(avisoDispensado)
      .where(and(inArray(avisoDispensado.setorId, lista), gte(avisoDispensado.dispensadoEm, desde)))
      .groupBy(avisoDispensado.setorId),
    db
      .select({ setorId: setorConfig.setorId, minutos: setorConfig.minutosAvisoParada })
      .from(setorConfig)
      .where(inArray(setorConfig.setorId, lista)),
  ]);

  const atividade: Partial<Record<SetorId, AtividadeDoSetor>> = {};
  for (const s of setores) {
    const aberta = abertas.find((p) => p.setorId === s);
    atividade[s] = {
      pausaAberta: aberta
        ? {
            id: aberta.id,
            categoria: aberta.categoria ?? null,
            motivo: aberta.motivo,
            inicio: new Date(aberta.inicio),
            planejada: aberta.planejada,
          }
        : null,
      fimUltimaPausa: quando(fins.find((f) => f.setorId === s)?.fim),
      ultimaDispensa: quando(dispensas.find((d) => d.setorId === s)?.em),
      minutosLimite: configs.find((c) => c.setorId === s)?.minutos ?? MINUTOS_AVISO_PADRAO[s],
    };
  }
  return atividade;
}

/** Tudo o que o resumo precisa, menos as versões (lidas antes, para a checagem). */
export async function lerDadosDoAgora(
  dia: string,
  versoes: Partial<Record<SetorId, number>>,
  db: Leitor,
): Promise<DadosDoAgora> {
  const [setores, producao, jornadas, medidas, metas, atividade] = await Promise.all([
    db.select({ id: setor.id, nome: setor.nome }).from(setor),
    db
      .select({
        setorId: vProducaoDia.setorId,
        tipo: vProducaoDia.tipo,
        medidaId: vProducaoDia.medidaId,
        placas: vProducaoDia.placas,
        primeiroEm: vProducaoDia.primeiroEm,
        ultimoEm: vProducaoDia.ultimoEm,
      })
      .from(vProducaoDia)
      .where(eq(vProducaoDia.dia, dia)),
    db
      .select({ setorId: jornada.setorId, fechadaEm: jornada.fechadaEm })
      .from(jornada)
      .where(eq(jornada.dia, dia)),
    db
      .select({ id: medida.id, comprimentoM: medida.comprimentoM, ordem: medida.ordem })
      .from(medida),
    lerMetasDoDia(dia, db),
    lerAtividade(dia, db),
  ]);

  const nomes: Partial<Record<SetorId, string>> = {};
  for (const s of setores) if (ehSetor(s.id)) nomes[s.id] = s.nome;

  return {
    dia,
    nomes,
    versoes,
    producao: producao.map((l) => ({
      ...l,
      placas: Number(l.placas),
      primeiroEm: new Date(l.primeiroEm),
      ultimoEm: new Date(l.ultimoEm),
    })),
    jornadas: jornadas.map((j) => ({
      setorId: j.setorId,
      fechadaEm: j.fechadaEm ? new Date(j.fechadaEm) : null,
    })),
    medidas: medidas.map((m) => ({ ...m, comprimentoM: Number(m.comprimentoM) })),
    metas,
    atividade,
  };
}

/**
 * Para o polling: com `v` igual à versão atual (e o prazo dela, se houver, ainda por vir) devolve
 * `{ mudou: false }` depois de ler só `setor_estado`; senão, o resumo inteiro. O prazo faz a parada sem
 * motivo aparecer sem escrita nova: passado o limite, a mesma versão deixa de valer.
 */
export async function resumoAgoraSeMudou(
  v: string | null | undefined,
  agora: Date = new Date(),
  db: Leitor = dbLeitura(),
): Promise<ResumoAgora | SemMudanca> {
  const dia = diaDe(agora);
  // As versões são lidas antes das somas: se uma escrita cair no meio, a versão devolvida é a
  // anterior e a chamada seguinte busca de novo (nunca fica um número novo com versão velha).
  const versoes = await lerVersoes(db);
  if (versaoAindaVale(v, versaoAgregada(dia, versoes), agora)) return { mudou: false };
  return montarResumo(await lerDadosDoAgora(dia, versoes, db), agora);
}

/** O resumo dos 3 setores agora ("hoje" = dia civil em America/Sao_Paulo). */
export async function resumoAgora(
  agora: Date = new Date(),
  db: Leitor = dbLeitura(),
): Promise<ResumoAgora> {
  return (await resumoAgoraSeMudou(null, agora, db)) as ResumoAgora;
}
