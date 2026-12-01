"use server";
// Corrigir, lançar e revisar um registro do RH · Desempenho (SCRUM-73). RH e Admin: `exigirRH()` no servidor (o RH
// também corrige os pacotes e os números de cada operadora). Grava em transação pela porta de escrita (lib/dominio/correcoes.ts),
// com `registro_acao`, e expira na hora as tags do dia e do mês do setor (`updateTag`): o registro, a célula, os
// números do topo e o histórico do setor já leem o valor novo. Com pacote, também `estoque` e `op`.
import { updateTag } from "next/cache";

import { origemDaRequisicao } from "@/lib/auditoria/origem";
import { AcessoNegado, exigirRH } from "@/lib/auth/acesso";
import { transacao } from "@/lib/db/cliente";
import { aplicarCorrecao, type ErroCorrecao, marcarRevisado as marcarRevisadoNoBanco } from "@/lib/dominio/correcoes";
import { aplicarCorrecaoDoLote } from "@/lib/dominio/correcoes-lote";
import { diaDe } from "@/lib/dominio/tempo";
import { pedidoCorrecao, pedidoCorrecaoLote, pedidoRevisado } from "@/lib/validacao/correcao";

export type RespostaCorrecao =
  | { ok: true; tipo: "correcao" | "lancamento"; mexeuEmPacotes: boolean }
  | { ok: false; erro: ErroCorrecao | "sem_permissao" | "invalido" };

async function autor() {
  try {
    const { usuarioId } = await exigirRH();
    return { usuarioId, origem: await origemDaRequisicao() };
  } catch (erro) {
    if (erro instanceof AcessoNegado) return null;
    throw erro;
  }
}

/**
 * Corrige os totais (e o horário) de um setor num dia anterior a hoje; num dia sem registro, lança o dia
 * (jornada `origem = 'rh'`, linhas `natureza = 'lancamento'`). Motivo obrigatório.
 */
export async function corrigirRegistro(entrada: unknown): Promise<RespostaCorrecao> {
  const quem = await autor();
  if (!quem) return { ok: false, erro: "sem_permissao" };
  const lido = pedidoCorrecao.safeParse(entrada);
  if (!lido.success) return { ok: false, erro: "invalido" };
  const agora = new Date();
  const r = await transacao((tx) => aplicarCorrecao(tx, lido.data, { ...quem, agora, hoje: diaDe(agora) }));
  if (!r.ok) return r;
  for (const tag of r.invalidar) updateTag(tag);
  return { ok: true, tipo: r.tipo, mexeuEmPacotes: r.mexeuEmPacotes };
}

/** "Marcar como revisado" num dia fechado com zero: tira o alerta sem mudar números. */
export async function marcarRevisado(entrada: unknown): Promise<{ ok: true } | { ok: false; erro: "sem_permissao" | "invalido" | "nao_encontrado" | "nada_a_revisar" }> {
  const quem = await autor();
  if (!quem) return { ok: false, erro: "sem_permissao" };
  const lido = pedidoRevisado.safeParse(entrada);
  if (!lido.success) return { ok: false, erro: "invalido" };
  const agora = new Date();
  const r = await transacao((tx) => marcarRevisadoNoBanco(tx, lido.data, { ...quem, agora, hoje: diaDe(agora) }));
  if (!r.ok) return r;
  for (const tag of r.invalidar) updateTag(tag);
  return { ok: true };
}

/** Lançar um dia sem registro: o mesmo formulário e a mesma regra (o dia sem jornada vira lançamento). */
export async function lancarDia(entrada: unknown): Promise<RespostaCorrecao> {
  return corrigirRegistro(entrada);
}

export type RespostaCorrecaoLote = { ok: true } | { ok: false; erro: ErroCorrecao | "sem_permissao" | "invalido" };

/** "Corrigir lote/pacote" no histórico do setor (RH e Admin): os totais de cada medida dentro do lote. */
export async function corrigirLote(entrada: unknown): Promise<RespostaCorrecaoLote> {
  const quem = await autor();
  if (!quem) return { ok: false, erro: "sem_permissao" };
  const lido = pedidoCorrecaoLote.safeParse(entrada);
  if (!lido.success) return { ok: false, erro: "invalido" };
  const agora = new Date();
  const r = await transacao((tx) => aplicarCorrecaoDoLote(tx, lido.data, { ...quem, agora, hoje: diaDe(agora) }));
  if (!r.ok) return r;
  for (const tag of r.invalidar) updateTag(tag);
  return { ok: true };
}
