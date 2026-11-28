// Leitura única do "agora" (SCRUM-39): os 3 setores com valor do dia, meta, %, falta/acima, ritmo,
// "Bate a meta", quebra por medida, primeiro/último registro, situação e versão.
// Sem `use cache`: hoje é lido direto do banco, a cada chamada. Só de servidor. Não confere sessão:
// quem chama (a rota `/api/agora` ou a página, atrás de <Suspense>) é que confere.
//
// A montagem do resumo (`montarResumo`) é pura: recebe as linhas lidas e o "agora". A leitura do
// banco fica em `lerDadosDoAgora`, para os testes usarem o PGlite.
import { eq, inArray } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { dbLeitura } from "../db/cliente";
import type * as schema from "../db/schema";
import { jornada, medida, setor, setorEstado, vProducaoDia } from "../db/schema";
import { bateMeta, faltam, pctBarra, pctMeta, ritmo } from "../dominio/metas";
import {
  type LinhaProducao,
  SEM_PRODUCAO,
  TIPOS_QUE_CONTAM,
  type TipoRegistro,
  UNIDADE,
  valorDoSetor,
} from "../dominio/producao";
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

/**
 * Meta do dia de cada setor. Ponto único: até a tela de metas (SCRUM-51) é 270 fixo
 * para os três setores; o SCRUM-51 troca o corpo desta função pela leitura de `meta_setor`.
 */
export const META_DO_DIA_PADRAO = 270;
// Setor e dia ficam na assinatura para o SCRUM-51 não mudar quem chama.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function metaDoDia(_setor: SetorId, _dia: string): number {
  return META_DO_DIA_PADRAO;
}

// ---------------------------------------------------------------------------
// Tipos (contrato com as telas: `.card/plano.md`, "Contratos entre as frentes")
// ---------------------------------------------------------------------------

/** `pausado` e `parado_sem_motivo` ficam reservados para o SCRUM-47. */
export type SituacaoSetor =
  | "rodando"
  | "sem_producao"
  | "fechado"
  | "pausado"
  | "parado_sem_motivo";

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
  /** Reservados para o SCRUM-47: sempre `null` neste card. */
  pausaCategoria: string | null;
  paradoDesde: string | null;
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
  /** `AAAA-MM-DD:vInj.vMon.vTes`. O dia entra para a virada da meia-noite zerar a tela. */
  versao: string;
  /** Dia civil em America/Sao_Paulo (`AAAA-MM-DD`). */
  dia: string;
};

/** Resposta quando o `?v=` é igual à versão atual. */
export type SemMudanca = { mudou: false };

// ---------------------------------------------------------------------------
// Contas puras
// ---------------------------------------------------------------------------

/** Versão agregada: dia + as 3 versões na ordem das telas. */
export function versaoAgregada(dia: string, versoes: Readonly<Partial<Record<SetorId, number>>>): string {
  return `${dia}:${ORDEM_SETORES.map((s) => versoes[s] ?? 0).join(".")}`;
}

/** Jornada como o resumo precisa. */
export type JornadaDoDia = { fechadaEm: Date | null };

/**
 * `fechado` (jornada fechada) > `sem_producao` (nenhum registro hoje) > `rodando`.
 * Pausa e parada entram no SCRUM-47.
 */
export function situacaoDoSetor(temRegistro: boolean, jornadaHoje: JornadaDoDia | null): SituacaoSetor {
  if (jornadaHoje?.fechadaEm) return "fechado";
  if (!temRegistro) return "sem_producao";
  return "rodando";
}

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
};

const minutosEntre = (de: Date, ate: Date) => (ate.getTime() - de.getTime()) / 60_000;

/** Resumo de um setor a partir das linhas de hoje dele. */
export function montarResumoSetor(
  setorId: SetorId,
  dados: DadosDoAgora,
  agora: Date,
): ResumoSetor {
  const linhas = dados.producao.filter((l) => l.setorId === setorId);
  const jornadaHoje = dados.jornadas.find((j) => j.setorId === setorId) ?? null;
  const bruto = valorDoSetor(setorId, linhas);
  const valor = bruto === SEM_PRODUCAO ? 0 : bruto;
  const meta = metaDoDia(setorId, dados.dia);
  const situacao = situacaoDoSetor(linhas.length > 0, jornadaHoje);

  const primeiro = linhas.length
    ? new Date(Math.min(...linhas.map((l) => l.primeiroEm.getTime())))
    : null;
  const ultimo = linhas.length
    ? new Date(Math.max(...linhas.map((l) => l.ultimoEm.getTime())))
    : null;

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

  return {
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
    pausaCategoria: null,
    paradoDesde: null,
    versao: dados.versoes[setorId] ?? 0,
    porMedida: porMedida.filter((p) => p.placas !== 0),
    primeiroEm: primeiro?.toISOString() ?? null,
    ultimoEm: ultimo?.toISOString() ?? null,
  };
}

/** O resumo dos 3 setores, na ordem das telas. Puro. */
export function montarResumo(dados: DadosDoAgora, agora: Date): ResumoAgora {
  return {
    setores: ORDEM_SETORES.map((s) => montarResumoSetor(s, dados, agora)),
    atualizadoEm: agora.toISOString(),
    versao: versaoAgregada(dados.dia, dados.versoes),
    dia: dados.dia,
  };
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

const ehSetor = (id: string): id is SetorId => (ORDEM_SETORES as readonly string[]).includes(id);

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

/** Tudo o que o resumo precisa, menos as versões (lidas antes, para a checagem). */
export async function lerDadosDoAgora(
  dia: string,
  versoes: Partial<Record<SetorId, number>>,
  db: Leitor,
): Promise<DadosDoAgora> {
  const [setores, producao, jornadas, medidas] = await Promise.all([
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
  };
}

/**
 * Para o polling: com `v` igual à versão atual devolve `{ mudou: false }` depois de ler só
 * `setor_estado`; senão, o resumo inteiro.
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
  if (v && v === versaoAgregada(dia, versoes)) return { mudou: false };
  return montarResumo(await lerDadosDoAgora(dia, versoes, db), agora);
}

/** O resumo dos 3 setores agora ("hoje" = dia civil em America/Sao_Paulo). */
export async function resumoAgora(
  agora: Date = new Date(),
  db: Leitor = dbLeitura(),
): Promise<ResumoAgora> {
  return (await resumoAgoraSeMudou(null, agora, db)) as ResumoAgora;
}
