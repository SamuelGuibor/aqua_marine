// Escritas do RH em RH · Pausas: classificar (ou reclassificar) uma parada (SCRUM-78) e salvar "Motivos e regras"
// (SCRUM-79). Cada uma recebe o `tx` e o autor já conferido (`exigirRH` fica na action), grava `registro_acao` na
// mesma transação, sobe a versão dos setores afetados (`marcarMudanca`: /api/agora e o tablet veem na próxima
// consulta) e devolve as tags de cache a invalidar. Sem `next/*`: os testes rodam no PGlite.
import { and, eq, inArray, isNull, max, or } from "drizzle-orm";

import type { Tx } from "../auth/banco";
import { diferenca } from "../auditoria/limpar";
import { registrarAcao, type Origem } from "../auditoria/registrar-acao";
import { TAG_CONFIG_PAUSAS, tagPausas, tagsDoDia } from "../cache/tags";
import { MOTIVOS_DE_PAUSA } from "../db/catalogo-pausas";
import { pausa, pausaCategoria, pausaMotivo, setorConfig } from "../db/schema";
import {
  type EntradaClassificar,
  type EntradaMotivosERegras,
  LIMITE_DESCRICAO_RH,
  LIMITE_NOME_MOTIVO,
  MINUTOS_AVISO,
} from "../validacao/pausas-rh";
import { MINUTOS_AVISO_PADRAO } from "./pausas";
import { marcarMudanca, travarSetor } from "./setor-estado";
import type { SetorId } from "./tablets";

export type AutorRH = { usuarioId: string; origem?: Origem };
type Erro<E extends string> = { ok: false; erro: E };

export type ErroClassificar =
  | "nao_encontrada"
  | "em_andamento"
  | "categoria_invalida"
  | "motivo_invalido"
  | "motivo_obrigatorio"
  | "descricao_longa";

/**
 * Classifica (ou reclassifica) a parada: categoria, motivo ativo da categoria para o setor (ou comum), cópia do
 * nome (`motivo_texto`) e de `planejada` (Refeição tira do tempo parado), `origem = 'rh'`, `classificada_por/em`
 * e a descrição do RH em `descricao_rh` (a do operador fica). Só parada encerrada.
 */
export async function classificarPausaNoBanco(
  tx: Tx,
  dados: EntradaClassificar,
  autor: AutorRH,
  agora: Date = new Date(),
): Promise<{ ok: true; tags: string[] } | Erro<ErroClassificar>> {
  const descricao = dados.descricao?.trim() || null;
  if (descricao && descricao.length > LIMITE_DESCRICAO_RH) return { ok: false, erro: "descricao_longa" };

  const [p] = await tx.select().from(pausa).where(eq(pausa.id, dados.pausaId)).for("update");
  if (!p) return { ok: false, erro: "nao_encontrada" };
  if (!p.fim) return { ok: false, erro: "em_andamento" };

  const [cat] = await tx
    .select()
    .from(pausaCategoria)
    .where(and(eq(pausaCategoria.id, dados.categoriaId), eq(pausaCategoria.ativa, true)));
  if (!cat) return { ok: false, erro: "categoria_invalida" };

  const motivos = await tx
    .select({ id: pausaMotivo.id, nome: pausaMotivo.nome })
    .from(pausaMotivo)
    .where(
      and(
        eq(pausaMotivo.categoriaId, cat.id),
        eq(pausaMotivo.ativo, true),
        or(isNull(pausaMotivo.setorId), eq(pausaMotivo.setorId, p.setorId)),
      ),
    );
  let motivo: { id: string; nome: string } | null = null;
  if (dados.motivoId) {
    motivo = motivos.find((m) => m.id === dados.motivoId) ?? null;
    if (!motivo) return { ok: false, erro: "motivo_invalido" };
  } else if (motivos.length > 0) {
    return { ok: false, erro: "motivo_obrigatorio" };
  }

  const antes = {
    origem: p.origem,
    categoriaId: p.categoriaId,
    motivoId: p.motivoId,
    motivoTexto: p.motivoTexto,
    planejada: p.planejada,
    descricaoRh: p.descricaoRh,
  };
  const depois = {
    origem: "rh" as const,
    categoriaId: cat.id,
    motivoId: motivo?.id ?? null,
    motivoTexto: motivo?.nome ?? null,
    planejada: cat.planejada,
    descricaoRh: descricao,
  };
  await tx
    .update(pausa)
    .set({ ...depois, classificadaPor: autor.usuarioId, classificadaEm: agora })
    .where(eq(pausa.id, p.id));

  await registrarAcao(tx, {
    acao: "pausa.classificada",
    ator: { tipo: "usuario", usuarioId: autor.usuarioId },
    entidade: "pausa",
    entidadeId: p.id,
    ...diferenca(antes, depois),
    origem: autor.origem,
  });

  const setorId = p.setorId as SetorId;
  await travarSetor(tx, setorId);
  await marcarMudanca(tx, setorId, { agora });
  return { ok: true, tags: [tagPausas(p.dia), ...tagsDoDia(setorId, p.dia)] };
}

// ---------------------------------------------------------------------------
// Motivos e regras (SCRUM-79)
// ---------------------------------------------------------------------------

const SETORES: readonly SetorId[] = ["inj", "mon", "tes"];

/** Categorias de lista única (os três setores): as que têm `comum` no seed (Refeição, Energia, Pessoas). */
export const CATEGORIAS_LISTA_UNICA: ReadonlySet<string> = new Set(
  Object.entries(MOTIVOS_DE_PAUSA)
    .filter(([, l]) => l.comum)
    .map(([id]) => id),
);

/** O índice que segura "nome único entre os ativos da categoria e do setor". */
export const INDICE_NOME_MOTIVO = "pausa_motivo_nome_ativo_idx";

export type ErroMotivosERegras =
  | "minutos_invalidos"
  | "categoria_invalida"
  | "setor_invalido"
  | "nome_vazio"
  | "nome_longo"
  | "nome_repetido"
  | "motivo_nao_encontrado";

const chaveNome = (categoriaId: string, setorId: string | null, nome: string) =>
  `${categoriaId}|${setorId ?? "*"}|${nome.trim().toLowerCase()}`;

const minutosValidos = (m: number) =>
  Number.isInteger(m) && m >= MINUTOS_AVISO.minimo && m <= MINUTOS_AVISO.maximo && m % MINUTOS_AVISO.passo === 0;

/**
 * "Salvar" do painel Motivos e regras, numa transação: os minutos do aviso que mudaram (`setor_config`), os
 * motivos a desativar (nunca apaga: some do tablet e do Classificar, o histórico guarda `motivo_texto`) e os
 * motivos novos (no fim da lista do setor, ou de todos nas categorias de lista única). Um `registro_acao` por
 * mudança; sobe a versão de cada setor afetado (o tablet relê a regra e o catálogo na próxima consulta).
 */
export async function salvarMotivosERegrasNoBanco(
  tx: Tx,
  dados: EntradaMotivosERegras,
  autor: AutorRH,
  agora: Date = new Date(),
): Promise<{ ok: true; tags: string[]; mudou: boolean } | Erro<ErroMotivosERegras>> {
  const ator = { tipo: "usuario" as const, usuarioId: autor.usuarioId };
  const afetados = new Set<SetorId>();
  const todos = () => SETORES.forEach((s) => afetados.add(s));

  // Validação antes de gravar qualquer coisa.
  for (const s of SETORES) {
    const m = dados.minutos[s];
    if (m !== undefined && !minutosValidos(m)) return { ok: false, erro: "minutos_invalidos" };
  }
  const categorias = await tx.select().from(pausaCategoria).where(eq(pausaCategoria.ativa, true));
  const ativos = await tx
    .select({ id: pausaMotivo.id, categoriaId: pausaMotivo.categoriaId, setorId: pausaMotivo.setorId, nome: pausaMotivo.nome })
    .from(pausaMotivo)
    .where(eq(pausaMotivo.ativo, true));
  const desativar = [...new Set(dados.desativar)];
  for (const id of desativar) if (!ativos.some((m) => m.id === id)) return { ok: false, erro: "motivo_nao_encontrado" };
  const nomes = new Set(
    ativos.filter((m) => !desativar.includes(m.id)).map((m) => chaveNome(m.categoriaId, m.setorId, m.nome)),
  );
  const novos = dados.novos.map((n) => ({ ...n, nome: n.nome.trim() }));
  for (const n of novos) {
    const cat = categorias.find((c) => c.id === n.categoriaId);
    if (!cat || cat.pergunta === null) return { ok: false, erro: "categoria_invalida" };
    const unica = CATEGORIAS_LISTA_UNICA.has(cat.id);
    if (unica ? n.setorId !== null : n.setorId === null) return { ok: false, erro: "setor_invalido" };
    if (!n.nome) return { ok: false, erro: "nome_vazio" };
    if (n.nome.length > LIMITE_NOME_MOTIVO) return { ok: false, erro: "nome_longo" };
    // Repetido no mesmo setor, ou igual a um comum que o tablet já mostra para esse setor.
    const repetido =
      nomes.has(chaveNome(n.categoriaId, n.setorId, n.nome)) ||
      (n.setorId !== null && nomes.has(chaveNome(n.categoriaId, null, n.nome)));
    if (repetido) return { ok: false, erro: "nome_repetido" };
    nomes.add(chaveNome(n.categoriaId, n.setorId, n.nome));
  }

  // Minutos do aviso.
  const configs = await tx
    .select({ setorId: setorConfig.setorId, minutos: setorConfig.minutosAvisoParada })
    .from(setorConfig)
    .where(inArray(setorConfig.setorId, [...SETORES]));
  for (const s of SETORES) {
    const novo = dados.minutos[s];
    if (novo === undefined) continue;
    const linha = configs.find((c) => c.setorId === s);
    const anterior = linha?.minutos ?? MINUTOS_AVISO_PADRAO[s];
    if (linha && anterior === novo) continue;
    if (linha) {
      await tx
        .update(setorConfig)
        .set({ minutosAvisoParada: novo, atualizadoPor: autor.usuarioId, atualizadoEm: agora })
        .where(eq(setorConfig.setorId, s));
    } else {
      await tx
        .insert(setorConfig)
        .values({ setorId: s, minutosAvisoParada: novo, atualizadoPor: autor.usuarioId, atualizadoEm: agora });
    }
    await registrarAcao(tx, {
      acao: "pausa.regra_alterada",
      ator,
      entidade: "setor_config",
      entidadeId: s,
      antes: { minutosAvisoParada: anterior },
      depois: { minutosAvisoParada: novo },
      origem: autor.origem,
    });
    afetados.add(s);
  }

  // Desativar (antes de criar: o nome desativado pode voltar como novo).
  for (const id of desativar) {
    const m = ativos.find((x) => x.id === id)!;
    await tx.update(pausaMotivo).set({ ativo: false }).where(eq(pausaMotivo.id, id));
    await registrarAcao(tx, {
      acao: "motivo.desativado",
      ator,
      entidade: "pausa_motivo",
      entidadeId: id,
      antes: { ativo: true },
      depois: { ativo: false, nome: m.nome, categoriaId: m.categoriaId, setorId: m.setorId },
      origem: autor.origem,
    });
    if (m.setorId) afetados.add(m.setorId as SetorId);
    else todos();
  }

  // Criar, no fim da lista do setor (ou da lista comum).
  for (const n of novos) {
    const [linha] = await tx
      .select({ ultima: max(pausaMotivo.ordem) })
      .from(pausaMotivo)
      .where(
        and(
          eq(pausaMotivo.categoriaId, n.categoriaId),
          n.setorId === null ? isNull(pausaMotivo.setorId) : eq(pausaMotivo.setorId, n.setorId),
        ),
      );
    const ordem = Number(linha?.ultima ?? 0) + 1;
    const [criado] = await tx
      .insert(pausaMotivo)
      .values({ categoriaId: n.categoriaId, setorId: n.setorId, nome: n.nome, ordem, ativo: true, criadoEm: agora })
      .returning({ id: pausaMotivo.id });
    await registrarAcao(tx, {
      acao: "motivo.criado",
      ator,
      entidade: "pausa_motivo",
      entidadeId: criado.id,
      depois: { categoriaId: n.categoriaId, setorId: n.setorId, nome: n.nome, ordem },
      origem: autor.origem,
    });
    if (n.setorId) afetados.add(n.setorId);
    else todos();
  }

  for (const s of SETORES) {
    if (!afetados.has(s)) continue;
    await travarSetor(tx, s);
    await marcarMudanca(tx, s, { agora });
  }
  return { ok: true, tags: afetados.size ? [TAG_CONFIG_PAUSAS] : [], mudou: afetados.size > 0 };
}
