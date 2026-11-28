// Regras do cadastro de tablets feitas pelo administrador (SCRUM-36): criar, editar, gerar novo ID,
// desvincular e arquivar. Cada uma recebe o `tx` e o autor já conferido (`exigirAdmin` fica na action).
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { diferenca } from "../auditoria/limpar";
import { registrarAcao, type Origem } from "../auditoria/registrar-acao";
import { tablet, tabletVinculo } from "../db/schema";
import { formarCodigo, PREFIXO_SETOR, type SetorId, validarNome } from "../dominio/tablets";
import type { Tx } from "./banco";

type Erro<E extends string> = { ok: false; erro: E };

/** Índice que segura "nome único entre os não arquivados" (sem diferenciar maiúsculas). */
export const INDICE_NOME_TABLET = "tablet_nome_ativo_idx";

type Autor = { usuarioId: string; origem?: Origem };

export function ehSetor(valor: unknown): valor is SetorId {
  return typeof valor === "string" && Object.hasOwn(PREFIXO_SETOR, valor);
}

/**
 * Próximo número do código: global, nunca reaproveitado (nada se apaga e o número só cresce).
 * A trava de transação serializa quem gera código ao mesmo tempo; o `unique` segura o resto.
 */
async function proximoNumero(tx: Tx): Promise<number> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('tablet.codigo_seq'))`);
  const [{ maior }] = await tx
    .select({ maior: sql<number>`coalesce(max(${tablet.codigoSeq}), 0)::int` })
    .from(tablet);
  return Number(maior) + 1;
}

async function nomeEmUso(tx: Tx, nome: string, excetoId?: string): Promise<boolean> {
  const achados = await tx
    .select({ id: tablet.id })
    .from(tablet)
    .where(
      and(
        sql`lower(${tablet.nome}) = lower(${nome})`,
        isNull(tablet.arquivadoEm),
        excetoId ? ne(tablet.id, excetoId) : undefined,
      ),
    )
    .limit(1);
  return achados.length > 0;
}

async function tabletAtivo(tx: Tx, tabletId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(tabletId)) return undefined;
  const [linha] = await tx
    .select()
    .from(tablet)
    .where(and(eq(tablet.id, tabletId), isNull(tablet.arquivadoEm)))
    .limit(1)
    .for("update");
  return linha;
}

/** Revoga o vínculo ativo, se houver; devolve o id dele. */
async function revogarVinculo(
  tx: Tx,
  tabletId: string,
  motivo: "novo_codigo" | "desvinculado_admin",
  agora: Date,
): Promise<string | null> {
  const [revogado] = await tx
    .update(tabletVinculo)
    .set({ revogadoEm: agora, revogadoMotivo: motivo })
    .where(and(eq(tabletVinculo.tabletId, tabletId), isNull(tabletVinculo.revogadoEm)))
    .returning({ id: tabletVinculo.id });
  return revogado?.id ?? null;
}

export async function criarTabletNoBanco(
  tx: Tx,
  dados: { nome: string; setorId: string },
  { usuarioId, origem }: Autor,
  agora = new Date(),
): Promise<{ ok: true; tabletId: string; codigo: string } | Erro<"nome_vazio" | "nome_repetido" | "setor_invalido">> {
  const nome = validarNome(typeof dados.nome === "string" ? dados.nome : "");
  if (!nome.ok) return nome;
  if (!ehSetor(dados.setorId)) return { ok: false, erro: "setor_invalido" };
  if (await nomeEmUso(tx, nome.nome)) return { ok: false, erro: "nome_repetido" };

  const seq = await proximoNumero(tx);
  const codigo = formarCodigo(dados.setorId, seq);
  const [novo] = await tx
    .insert(tablet)
    .values({
      nome: nome.nome,
      modo: "setor",
      setorId: dados.setorId,
      codigo,
      codigoSeq: seq,
      codigoGeradoEm: agora,
      criadoPor: usuarioId,
      criadoEm: agora,
    })
    .returning({ id: tablet.id });

  await registrarAcao(tx, {
    acao: "tablet.criado",
    ator: { tipo: "usuario", usuarioId },
    entidade: "tablet",
    entidadeId: novo.id,
    depois: { nome: nome.nome, setor_id: dados.setorId, codigo },
    origem,
  });
  return { ok: true, tabletId: novo.id, codigo };
}

/** O código não muda ao editar, nem quando o setor muda (vale no próximo carregamento do aparelho). */
export async function editarTabletNoBanco(
  tx: Tx,
  dados: { tabletId: string; nome: string; setorId: string },
  { usuarioId, origem }: Autor,
): Promise<{ ok: true } | Erro<"nome_vazio" | "nome_repetido" | "setor_invalido" | "nao_encontrado">> {
  const nome = validarNome(typeof dados.nome === "string" ? dados.nome : "");
  if (!nome.ok) return nome;
  if (!ehSetor(dados.setorId)) return { ok: false, erro: "setor_invalido" };
  const atual = await tabletAtivo(tx, dados.tabletId);
  if (!atual) return { ok: false, erro: "nao_encontrado" };
  if (await nomeEmUso(tx, nome.nome, atual.id)) return { ok: false, erro: "nome_repetido" };

  const mudou = diferenca(
    { nome: atual.nome, setor_id: atual.setorId },
    { nome: nome.nome, setor_id: dados.setorId },
  );
  if (!mudou.depois) return { ok: true };

  await tx.update(tablet).set({ nome: nome.nome, setorId: dados.setorId }).where(eq(tablet.id, atual.id));
  await registrarAcao(tx, {
    acao: "tablet.editado",
    ator: { tipo: "usuario", usuarioId },
    entidade: "tablet",
    entidadeId: atual.id,
    ...mudou,
    origem,
  });
  return { ok: true };
}

/** Troca o código; o antigo deixa de vincular e o aparelho vinculado cai na hora (`novo_codigo`). */
export async function gerarNovoCodigoNoBanco(
  tx: Tx,
  tabletId: string,
  { usuarioId, origem }: Autor,
  agora = new Date(),
): Promise<{ ok: true; codigo: string } | Erro<"nao_encontrado">> {
  const atual = await tabletAtivo(tx, tabletId);
  if (!atual) return { ok: false, erro: "nao_encontrado" };
  // Tablet no modo `tv` não tem setor; o formulário não oferece esse modo (SCRUM-36).
  if (!ehSetor(atual.setorId)) return { ok: false, erro: "nao_encontrado" };

  const seq = await proximoNumero(tx);
  const codigo = formarCodigo(atual.setorId, seq);
  await tx
    .update(tablet)
    .set({ codigo, codigoSeq: seq, codigoGeradoEm: agora })
    .where(eq(tablet.id, atual.id));
  const vinculo = await revogarVinculo(tx, atual.id, "novo_codigo", agora);

  await registrarAcao(tx, {
    acao: "tablet.codigo_regenerado",
    ator: { tipo: "usuario", usuarioId },
    entidade: "tablet",
    entidadeId: atual.id,
    antes: { codigo: atual.codigo, ...(vinculo ? { vinculo_id: vinculo } : {}) },
    depois: { codigo, ...(vinculo ? { revogado_motivo: "novo_codigo" } : {}) },
    origem,
  });
  return { ok: true, codigo };
}

/** O cadastro fica com o mesmo código e volta para "Aguardando vínculo". */
export async function desvincularTabletNoBanco(
  tx: Tx,
  tabletId: string,
  { usuarioId, origem }: Autor,
  agora = new Date(),
): Promise<{ ok: true } | Erro<"nao_encontrado" | "sem_vinculo">> {
  const atual = await tabletAtivo(tx, tabletId);
  if (!atual) return { ok: false, erro: "nao_encontrado" };
  const vinculo = await revogarVinculo(tx, atual.id, "desvinculado_admin", agora);
  if (!vinculo) return { ok: false, erro: "sem_vinculo" };

  await registrarAcao(tx, {
    acao: "tablet.desvinculado",
    ator: { tipo: "usuario", usuarioId },
    entidade: "tablet",
    entidadeId: atual.id,
    antes: { vinculo_id: vinculo },
    depois: { revogado_motivo: "desvinculado_admin" },
    origem,
  });
  return { ok: true };
}

/** Não existe excluir: arquivado some da lista, mantém o nome nos históricos e perde o vínculo na hora. */
export async function arquivarTabletNoBanco(
  tx: Tx,
  tabletId: string,
  { usuarioId, origem }: Autor,
  agora = new Date(),
): Promise<{ ok: true } | Erro<"nao_encontrado">> {
  const atual = await tabletAtivo(tx, tabletId);
  if (!atual) return { ok: false, erro: "nao_encontrado" };
  const vinculo = await revogarVinculo(tx, atual.id, "desvinculado_admin", agora);
  await tx.update(tablet).set({ arquivadoEm: agora }).where(eq(tablet.id, atual.id));

  await registrarAcao(tx, {
    acao: "tablet.arquivado",
    ator: { tipo: "usuario", usuarioId },
    entidade: "tablet",
    entidadeId: atual.id,
    antes: { arquivado_em: null, ...(vinculo ? { vinculo_id: vinculo } : {}) },
    depois: { arquivado_em: agora.toISOString(), ...(vinculo ? { revogado_motivo: "desvinculado_admin" } : {}) },
    origem,
  });
  return { ok: true };
}
