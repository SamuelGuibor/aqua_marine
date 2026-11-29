"use server";
// RH · Pausas (SCRUM-78 e SCRUM-79): toda ação confere `exigirRH()` (rh e admin) no servidor, valida com zod, grava
// em transação com `registrarAcao` e invalida as tags com `updateTag` (a página volta desenhada na mesma resposta).
// As regras ficam em lib/dominio/pausas-rh.ts.
import { updateTag } from "next/cache";

import { origemDaRequisicao } from "@/lib/auditoria/origem";
import { exigirRH } from "@/lib/auth/acesso";
import { ehViolacaoUnica } from "@/lib/auth/banco";
import { transacao } from "@/lib/db/cliente";
import {
  classificarPausaNoBanco,
  type ErroClassificar,
  type ErroMotivosERegras,
  INDICE_NOME_MOTIVO,
  salvarMotivosERegrasNoBanco,
} from "@/lib/dominio/pausas-rh";
import {
  type EntradaClassificar,
  entradaClassificar,
  type EntradaMotivosERegras,
  entradaMotivosERegras,
} from "@/lib/validacao/pausas-rh";

type Erro<E extends string> = { ok: false; erro: E };

async function autor() {
  const { usuarioId } = await exigirRH();
  return { usuarioId, origem: await origemDaRequisicao() };
}

/** Classifica (ou reclassifica) a parada sem motivo. */
export async function classificarPausa(
  dados: EntradaClassificar,
): Promise<{ ok: true } | Erro<ErroClassificar | "dado_invalido">> {
  const quem = await autor();
  const lido = entradaClassificar.safeParse(dados);
  if (!lido.success) return { ok: false, erro: "dado_invalido" };
  const r = await transacao((tx) => classificarPausaNoBanco(tx, lido.data, quem));
  if (!r.ok) return r;
  for (const tag of r.tags) updateTag(tag);
  return { ok: true };
}

/**
 * "Salvar" de Motivos e regras: minutos do aviso, motivos novos e desativados, numa transação. Invalida
 * `config:pausas` (o catálogo do tablet e desta tela); a versão dos setores sobe, então o tablet ligado lê a regra
 * nova na próxima consulta de estado.
 */
export async function salvarMotivosERegras(
  dados: EntradaMotivosERegras,
): Promise<{ ok: true } | Erro<ErroMotivosERegras | "dado_invalido">> {
  const quem = await autor();
  const lido = entradaMotivosERegras.safeParse(dados);
  if (!lido.success) return { ok: false, erro: "dado_invalido" };
  try {
    const r = await transacao((tx) => salvarMotivosERegrasNoBanco(tx, lido.data, quem));
    if (!r.ok) return r;
    for (const tag of r.tags) updateTag(tag);
    return { ok: true };
  } catch (erro) {
    // Dois RH criando o mesmo nome ao mesmo tempo: o índice único recusa o segundo.
    if (ehViolacaoUnica(erro, INDICE_NOME_MOTIVO)) return { ok: false, erro: "nome_repetido" };
    throw erro;
  }
}
