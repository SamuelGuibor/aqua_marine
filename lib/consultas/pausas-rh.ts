// Leitura da tela RH · Pausas (SCRUM-77; síntese §3.4 `pausasDoPeriodo`). Uma leitura serve a todos os filtros:
// pausas e dispensas de `min(ontem, 1º do mês)` até hoje, o primeiro dia com jornada no mês, o catálogo (todas as
// categorias, motivos ativos com o setor) e as regras (minutos do aviso e início da jornada). Período, setor e
// motivo são filtrados no aparelho ("trocar de filtro não refaz a consulta").
// Cache: dias fechados com `use cache` e a tag `pausas:<dia>` de cada dia (a escrita de dia anterior invalida);
// hoje ao vivo; catálogo e regras com `config:pausas`. Só de servidor; não confere sessão (a página confere).
import { and, asc, eq, gte, lt, lte, min } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";

import { TAG_CONFIG_PAUSAS, tagPausas } from "../cache/tags";
import { dbLeitura } from "../db/cliente";
import { avisoDispensado, jornada, pausa, pausaCategoria, pausaMotivo, setorConfig } from "../db/schema";
import { MINUTOS_AVISO_PADRAO } from "../dominio/pausas";
import type { SetorId } from "../dominio/tablets";
import { diaDe } from "../dominio/tempo";
import { type Leitor, ORDEM_SETORES, type ResumoAgora, resumoAgora } from "./agora";

export type OrigemPausa = "operador" | "aviso_respondido" | "aviso_sem_resposta" | "rh";

export type PausaRH = {
  id: string;
  setorId: SetorId;
  dia: string;
  /** ISO. */
  inicio: string;
  /** ISO; `null` = em andamento. */
  fim: string | null;
  origem: OrigemPausa;
  /** `null` = "Sem motivo". */
  categoriaId: string | null;
  motivoId: string | null;
  /** Cópia do nome do motivo (desativar não muda o histórico). */
  motivoTexto: string | null;
  planejada: boolean;
  /** Texto do operador. */
  descricao: string | null;
  /** Texto do RH (soma-se ao do operador). */
  descricaoRh: string | null;
  avisoEm: string | null;
  respondidaEm: string | null;
  classificadaEm: string | null;
};

/** Um "Não parou" do aviso (conta em "Avisos do tablet"; não vira linha do registro). */
export type DispensaRH = { setorId: SetorId; dia: string };

export type MotivoRH = { id: string; nome: string; /** `null` = os três setores. */ setorId: SetorId | null; ordem: number };

export type CategoriaRH = {
  id: string;
  nome: string;
  /** "QUAL MANUTENÇÃO?"; `null` em Outro. */
  pergunta: string | null;
  cor: string;
  icone: string;
  planejada: boolean;
  ordem: number;
  /** Motivos ativos, na ordem do cadastro (os do setor e os comuns misturados; filtre por setor). */
  motivos: MotivoRH[];
};

export type ConfigPausasRH = {
  /** As categorias ativas, na ordem do tablet. */
  categorias: CategoriaRH[];
  /** `setor_config.minutos_aviso_parada` (padrão do seed sem linha). */
  minutos: Record<SetorId, number>;
  /** "07:00" (`setor_config.inicio_jornada`; 07:00 sem valor). */
  inicioJornada: Record<SetorId, string>;
};

export type PausasDoIntervalo = { pausas: PausaRH[]; dispensas: DispensaRH[] };

export type DadosPausasRH = PausasDoIntervalo & {
  /** Hoje (`AAAA-MM-DD`, São Paulo). */
  dia: string;
  ontem: string;
  /** `AAAA-MM-01` do mês de hoje. */
  inicioMes: string;
  /** Primeiro dia do mês com jornada (o "03/11" de "novembro, 03/11 até agora"); hoje se nenhum. */
  primeiroDiaDoMes: string;
  /** Hora do servidor (ISO). */
  atualizadoEm: string;
  config: ConfigPausasRH;
  /** "Setores agora" na primeira pintura (depois vem de /api/agora). */
  resumo: ResumoAgora;
};

const INICIO_PADRAO = "07:00";
const ehSetor = (v: string): v is SetorId => (ORDEM_SETORES as readonly string[]).includes(v);
const iso = (v: Date | string | null) => (v === null ? null : new Date(v).toISOString());

/** Dia anterior (`AAAA-MM-DD`), pelo calendário. */
export function diaAnterior(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d - 1)).toISOString().slice(0, 10);
}

/** Os dias de `de` a `ate`, inclusive. */
export function diasEntre(de: string, ate: string): string[] {
  const lista: string[] = [];
  for (let d = de; d <= ate; ) {
    lista.push(d);
    const [a, m, x] = d.split("-").map(Number);
    d = new Date(Date.UTC(a, m - 1, x + 1)).toISOString().slice(0, 10);
  }
  return lista;
}

const inicioDoDia = (dia: string) => new Date(`${dia}T00:00:00-03:00`);
const fimDoDia = (dia: string) => new Date(inicioDoDia(dia).getTime() + 86_400_000);

/** Pausas (por `dia`) e dispensas (pela hora) de `de` a `ate`, sem cache. */
export async function lerPausasDosDias(de: string, ate: string, db: Leitor): Promise<PausasDoIntervalo> {
  const [linhas, dispensas] = await Promise.all([
    db
      .select()
      .from(pausa)
      .where(and(gte(pausa.dia, de), lte(pausa.dia, ate)))
      .orderBy(asc(pausa.inicio)),
    db
      .select({ setorId: avisoDispensado.setorId, em: avisoDispensado.dispensadoEm })
      .from(avisoDispensado)
      .where(and(gte(avisoDispensado.dispensadoEm, inicioDoDia(de)), lt(avisoDispensado.dispensadoEm, fimDoDia(ate)))),
  ]);
  return {
    pausas: linhas
      .filter((p) => ehSetor(p.setorId))
      .map((p) => ({
        id: p.id,
        setorId: p.setorId as SetorId,
        dia: p.dia,
        inicio: iso(p.inicio)!,
        fim: iso(p.fim),
        origem: p.origem,
        categoriaId: p.categoriaId,
        motivoId: p.motivoId,
        motivoTexto: p.motivoTexto,
        planejada: p.planejada,
        descricao: p.descricao,
        descricaoRh: p.descricaoRh,
        avisoEm: iso(p.avisoEm),
        respondidaEm: iso(p.respondidaEm),
        classificadaEm: iso(p.classificadaEm),
      })),
    dispensas: dispensas
      .filter((d) => ehSetor(d.setorId))
      .map((d) => ({ setorId: d.setorId as SetorId, dia: diaDe(new Date(d.em)) })),
  };
}

/** Catálogo e regras, sem cache. */
export async function lerConfigPausasRH(db: Leitor): Promise<ConfigPausasRH> {
  const [categorias, motivos, configs] = await Promise.all([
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
      .where(eq(pausaMotivo.ativo, true))
      .orderBy(pausaMotivo.ordem, pausaMotivo.nome),
    db
      .select({ setorId: setorConfig.setorId, minutos: setorConfig.minutosAvisoParada, inicio: setorConfig.inicioJornada })
      .from(setorConfig),
  ]);
  const minutos = { ...MINUTOS_AVISO_PADRAO } as Record<SetorId, number>;
  const inicioJornada: Record<SetorId, string> = { inj: INICIO_PADRAO, mon: INICIO_PADRAO, tes: INICIO_PADRAO };
  for (const c of configs) {
    if (!ehSetor(c.setorId)) continue;
    minutos[c.setorId] = c.minutos;
    if (c.inicio) inicioJornada[c.setorId] = c.inicio.slice(0, 5);
  }
  return {
    categorias: categorias.map((c) => ({
      id: c.id,
      nome: c.nome,
      pergunta: c.pergunta,
      cor: c.cor,
      icone: c.icone,
      planejada: c.planejada,
      ordem: c.ordem,
      motivos: motivos
        .filter((m) => m.categoriaId === c.id)
        .map((m) => ({ id: m.id, nome: m.nome, setorId: m.setorId && ehSetor(m.setorId) ? m.setorId : null, ordem: m.ordem })),
    })),
    minutos,
    inicioJornada,
  };
}

/** Primeiro dia com jornada de `inicioMes` até `dia`; `dia` se nenhum. */
export async function lerPrimeiroDiaDoMes(inicioMes: string, dia: string, db: Leitor): Promise<string> {
  const [linha] = await db
    .select({ dia: min(jornada.dia) })
    .from(jornada)
    .where(and(gte(jornada.dia, inicioMes), lte(jornada.dia, dia)));
  return linha?.dia ?? dia;
}

/** O intervalo que a tela lê: de `min(ontem, 1º do mês)` a hoje. */
export function intervaloDaTela(dia: string): { ontem: string; inicioMes: string; de: string } {
  const ontem = diaAnterior(dia);
  const inicioMes = `${dia.slice(0, 7)}-01`;
  return { ontem, inicioMes, de: ontem < inicioMes ? ontem : inicioMes };
}

/** Tudo da tela, sem cache (os testes chamam esta). */
export async function lerPausasDoRH(agora: Date, db: Leitor): Promise<DadosPausasRH> {
  const dia = diaDe(agora);
  const { ontem, inicioMes, de } = intervaloDaTela(dia);
  const [intervalo, config, primeiroDiaDoMes, resumo] = await Promise.all([
    lerPausasDosDias(de, dia, db),
    lerConfigPausasRH(db),
    lerPrimeiroDiaDoMes(inicioMes, dia, db),
    resumoAgora(agora, db),
  ]);
  return { ...intervalo, dia, ontem, inicioMes, primeiroDiaDoMes, atualizadoEm: agora.toISOString(), config, resumo };
}

// ---------------------------------------------------------------------------
// Com cache (a página)
// ---------------------------------------------------------------------------

/** Dias fechados (anteriores a hoje): um registro de cache por intervalo, com a tag de cada dia. */
async function pausasDosDiasFechados(de: string, ate: string): Promise<PausasDoIntervalo> {
  "use cache";
  cacheLife("days");
  cacheTag(...diasEntre(de, ate).map(tagPausas));
  return lerPausasDosDias(de, ate, dbLeitura());
}

/** Catálogo e regras; o RH invalida ao salvar "Motivos e regras" (SCRUM-79). */
async function configPausasDoRH(): Promise<ConfigPausasRH> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAG_CONFIG_PAUSAS);
  return lerConfigPausasRH(dbLeitura());
}

/** A leitura da página `/rh/pausas`. Chame depois de conferir a sessão (atrás de `<Suspense>`). */
export async function pausasDoRH(agora: Date = new Date()): Promise<DadosPausasRH> {
  const db = dbLeitura();
  const dia = diaDe(agora);
  const { ontem, inicioMes, de } = intervaloDaTela(dia);
  const [fechados, hoje, config, primeiroDiaDoMes, resumo] = await Promise.all([
    pausasDosDiasFechados(de, ontem),
    lerPausasDosDias(dia, dia, db),
    configPausasDoRH(),
    lerPrimeiroDiaDoMes(inicioMes, dia, db),
    resumoAgora(agora, db),
  ]);
  return {
    pausas: [...fechados.pausas, ...hoje.pausas],
    dispensas: [...fechados.dispensas, ...hoje.dispensas],
    dia,
    ontem,
    inicioMes,
    primeiroDiaDoMes,
    atualizadoEm: agora.toISOString(),
    config,
    resumo,
  };
}
