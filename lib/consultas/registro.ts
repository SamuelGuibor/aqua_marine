// Admin › Registro de ações (SCRUM-43): as ações com o nome de quem fez e do item afetado.
// Sem cache (cada ação nova tem que aparecer na hora). Não confere papel: a página chama
// `paginaExigeAdmin()` antes. Só de servidor. O "hoje" vem de quem chama.
import { type SQL, and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Tx } from "../auth/banco";
import { acoesDoGrupo, type GrupoAcao } from "../auditoria/nomes";
import { dbLeitura } from "../db/cliente";
import { botaoEsp32, registroAcao, tablet, usuario } from "../db/schema";
import { FUSO } from "../dominio/calendario";
import { diaDe } from "../dominio/tempo";

export const POR_PAGINA = 50;

export const PERIODOS = ["hoje", "7", "30"] as const;
export type Periodo = (typeof PERIODOS)[number];

export function ehPeriodo(texto: string | undefined | null): texto is Periodo {
  return (PERIODOS as readonly string[]).includes(texto ?? "");
}

const DIAS: Record<Periodo, number> = { hoje: 1, "7": 7, "30": 30 };

/** Quantos minutos o fuso da fábrica está à frente (negativo: atrás) do UTC neste instante. */
function deslocamentoDoFuso(instante: Date): number {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: FUSO,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instante);
  const v = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value);
  const local = Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute"));
  return Math.round((local - Math.floor(instante.getTime() / 60_000) * 60_000) / 60_000);
}

/**
 * Começo do período no fuso da fábrica: "hoje" é a meia-noite de hoje em São Paulo;
 * "7" é a meia-noite de 6 dias atrás (hoje e os 6 anteriores); "30", de 29 dias atrás.
 */
export function inicioDoPeriodo(periodo: Periodo, agora: Date): Date {
  const [ano, mes, dia] = diaDe(agora).split("-").map(Number);
  const meiaNoiteUtc = Date.UTC(ano, mes - 1, dia - (DIAS[periodo] - 1));
  const palpite = new Date(meiaNoiteUtc);
  return new Date(meiaNoiteUtc - deslocamentoDoFuso(palpite) * 60_000);
}

export type AtorRegistro = "usuario" | "tablet" | "botao" | "sistema";

export type LinhaDoRegistro = {
  id: number;
  ocorridoEm: Date;
  ator: AtorRegistro;
  acao: string;
  /** Nome de quem fez: usuário ou tablet; nulo para botão e sistema. */
  quemNome: string | null;
  quemPapel: "rh" | "admin" | null;
  entidade: string | null;
  entidadeId: string | null;
  /** Nome do item afetado, quando é um tablet, um usuário ou um botão ESP32. */
  ondeNome: string | null;
  antes: unknown;
  depois: unknown;
};

export type FiltroDoRegistro = {
  periodo: Periodo;
  grupo?: GrupoAcao | null;
  /** Quantas páginas de 50 mostrar de uma vez ("Carregar mais" soma uma). Começa em 1. */
  paginas?: number;
  agora: Date;
};

export type RegistroParaAdmin = { itens: LinhaDoRegistro[]; temMais: boolean };

const quem = alias(usuario, "quem");
const quemTablet = alias(tablet, "quem_tablet");
const ondeUsuario = alias(usuario, "onde_usuario");
const ondeTablet = alias(tablet, "onde_tablet");
const ondeBotao = alias(botaoEsp32, "onde_botao");

export async function registroParaAdmin(
  { periodo, grupo, paginas = 1, agora }: FiltroDoRegistro,
  leitor: Pick<Tx, "select"> = dbLeitura(),
): Promise<RegistroParaAdmin> {
  const total = (Number.isInteger(paginas) && paginas > 0 ? Math.min(paginas, 40) : 1) * POR_PAGINA;
  const condicoes: SQL[] = [gte(registroAcao.ocorridoEm, inicioDoPeriodo(periodo, agora))];
  if (grupo) condicoes.push(inArray(registroAcao.acao, acoesDoGrupo(grupo)));

  // Uma linha a mais para saber se há o que carregar depois.
  const linhas = await leitor
    .select({
      id: registroAcao.id,
      ocorridoEm: registroAcao.ocorridoEm,
      ator: registroAcao.ator,
      acao: registroAcao.acao,
      usuarioNome: quem.nome,
      usuarioPapel: quem.papel,
      tabletNome: quemTablet.nome,
      entidade: registroAcao.entidade,
      entidadeId: registroAcao.entidadeId,
      ondeUsuario: ondeUsuario.nome,
      ondeTablet: ondeTablet.nome,
      ondeBotao: ondeBotao.nome,
      antes: registroAcao.antes,
      depois: registroAcao.depois,
    })
    .from(registroAcao)
    .leftJoin(quem, eq(quem.id, registroAcao.usuarioId))
    .leftJoin(quemTablet, eq(quemTablet.id, registroAcao.tabletId))
    .leftJoin(
      ondeUsuario,
      and(eq(registroAcao.entidade, "usuario"), sql`${ondeUsuario.id}::text = ${registroAcao.entidadeId}`),
    )
    .leftJoin(
      ondeTablet,
      and(eq(registroAcao.entidade, "tablet"), sql`${ondeTablet.id}::text = ${registroAcao.entidadeId}`),
    )
    .leftJoin(
      ondeBotao,
      and(eq(registroAcao.entidade, "botao_esp32"), sql`${ondeBotao.id}::text = ${registroAcao.entidadeId}`),
    )
    .where(and(...condicoes))
    .orderBy(desc(registroAcao.ocorridoEm), desc(registroAcao.id))
    .limit(total + 1);

  return {
    temMais: linhas.length > total,
    itens: linhas.slice(0, total).map((l) => {
      const ator = (["usuario", "tablet", "botao"].includes(l.ator) ? l.ator : "sistema") as AtorRegistro;
      return {
        id: l.id,
        ocorridoEm: l.ocorridoEm,
        ator,
        acao: l.acao,
        quemNome: ator === "usuario" ? l.usuarioNome : ator === "tablet" ? l.tabletNome : null,
        quemPapel: ator === "usuario" ? (l.usuarioPapel ?? null) : null,
        entidade: l.entidade,
        entidadeId: l.entidadeId,
        ondeNome: l.ondeUsuario ?? l.ondeTablet ?? l.ondeBotao ?? null,
        antes: l.antes,
        depois: l.depois,
      };
    }),
  };
}
