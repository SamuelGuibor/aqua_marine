// Escritas do RH em RH · Pausas: classificar (ou reclassificar) uma parada (SCRUM-78) e salvar "Motivos e regras"
// (SCRUM-79). Cada uma recebe o `tx` e o autor já conferido (`exigirRH` fica na action), grava `registro_acao` na
// mesma transação, sobe a versão dos setores afetados (`marcarMudanca`: /api/agora e o tablet veem na próxima
// consulta) e devolve as tags de cache a invalidar. Sem `next/*`: os testes rodam no PGlite.
import { and, eq, isNull, or } from "drizzle-orm";

import type { Tx } from "../auth/banco";
import { diferenca } from "../auditoria/limpar";
import { registrarAcao, type Origem } from "../auditoria/registrar-acao";
import { tagPausas, tagsDoDia } from "../cache/tags";
import { pausa, pausaCategoria, pausaMotivo } from "../db/schema";
import { LIMITE_DESCRICAO_RH, type EntradaClassificar } from "../validacao/pausas-rh";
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
