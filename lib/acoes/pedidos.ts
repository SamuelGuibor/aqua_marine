"use server";
// RH · Pedidos e estoque (SCRUM-74, 75, 76): papel rh ou admin (`exigirRH`), zod, transação com `registrarAcao`
// (dentro das funções de lib/dominio/estoque-escrita.ts) e `updateTag` para a própria tela ver na hora.
// Duplo clique: o `id` gerado no formulário (idem) é o id da OP ou do movimento.
import { updateTag } from "next/cache";

import { origemDaRequisicao } from "@/lib/auditoria/origem";
import { exigirRH } from "@/lib/auth/acesso";
import type { Tx } from "@/lib/auth/banco";
import { TAG_CONFIG_MEDIDAS, TAG_ESTOQUE, TAG_OP, tagDaOP } from "@/lib/cache/tags";
import { transacao } from "@/lib/db/cliente";
import {
  ajustarEstoque as ajustar,
  type Autor,
  cancelarOP as cancelar,
  criarOP as criar,
  definirMinimos as minimos,
  editarOP as editar,
  type ErroDoEstoque,
  expedirOP as expedir,
} from "@/lib/dominio/estoque-escrita";
import { dadosAjuste, dadosExpedicao, dadosMinimos, dadosOP } from "@/lib/validacao/pedidos";

export type ResultadoPedidos = { ok: true } | { ok: false; erro: ErroDoEstoque | "dado_invalido" };

/** Papel primeiro (rh ou admin, `exigirRH` lança `AcessoNegado`), depois a validação: sem sessão, nada é lido. */
async function autorRH(): Promise<Autor> {
  const { usuarioId } = await exigirRH();
  return { usuarioId, origem: await origemDaRequisicao() };
}

async function gravar<T extends { ok: boolean }>(
  autor: Autor,
  fn: (tx: Tx, autor: Autor, agora: Date) => Promise<T>,
  tags: (r: T) => string[],
): Promise<ResultadoPedidos> {
  const resultado = await transacao((tx) => fn(tx as unknown as Tx, autor, new Date()));
  if (!resultado.ok) return resultado as unknown as ResultadoPedidos;
  for (const tag of tags(resultado)) updateTag(tag);
  return { ok: true };
}

const invalido = { ok: false as const, erro: "dado_invalido" as const };

export async function criarOP(dados: unknown): Promise<ResultadoPedidos> {
  const autor = await autorRH();
  const d = dadosOP.safeParse(dados);
  if (!d.success) return invalido;
  return gravar(autor, (tx, a, agora) => criar(tx, d.data, a, agora), () => [TAG_OP, TAG_ESTOQUE, tagDaOP(d.data.id)]);
}

export async function editarOP(dados: unknown): Promise<ResultadoPedidos> {
  const autor = await autorRH();
  const d = dadosOP.safeParse(dados);
  if (!d.success) return invalido;
  return gravar(autor, (tx, a, agora) => editar(tx, d.data, a, agora), () => [TAG_OP, TAG_ESTOQUE, tagDaOP(d.data.id)]);
}

export async function cancelarOP(opId: unknown): Promise<ResultadoPedidos> {
  const autor = await autorRH();
  const d = dadosOP.shape.id.safeParse(opId);
  if (!d.success) return invalido;
  return gravar(autor, (tx, a, agora) => cancelar(tx, d.data, a, agora), () => [TAG_OP, TAG_ESTOQUE, tagDaOP(d.data)]);
}

export async function registrarExpedicao(dados: unknown): Promise<ResultadoPedidos> {
  const autor = await autorRH();
  const d = dadosExpedicao.safeParse(dados);
  if (!d.success) return invalido;
  return gravar(autor, (tx, a, agora) => expedir(tx, d.data, a, agora), () => [TAG_OP, TAG_ESTOQUE, tagDaOP(d.data.opId)]);
}

export async function ajustarEstoque(dados: unknown): Promise<ResultadoPedidos> {
  const autor = await autorRH();
  const d = dadosAjuste.safeParse(dados);
  if (!d.success) return invalido;
  return gravar(autor, (tx, a, agora) => ajustar(tx, d.data, a, agora), () => [TAG_ESTOQUE, TAG_OP]);
}

export async function definirMinimos(dados: unknown): Promise<ResultadoPedidos> {
  const autor = await autorRH();
  const d = dadosMinimos.safeParse(dados);
  if (!d.success) return invalido;
  return gravar(autor, (tx, a) => minimos(tx, d.data.porMedida, a), () => [TAG_ESTOQUE, TAG_CONFIG_MEDIDAS]);
}
