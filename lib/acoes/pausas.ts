"use server";
// RH · Pausas (SCRUM-78 e SCRUM-79): toda ação confere `exigirRH()` (rh e admin) no servidor, valida com zod, grava
// em transação com `registrarAcao` e invalida as tags com `updateTag` (a página volta desenhada na mesma resposta).
// As regras ficam em lib/dominio/pausas-rh.ts.
import { updateTag } from "next/cache";

import { origemDaRequisicao } from "@/lib/auditoria/origem";
import { exigirRH } from "@/lib/auth/acesso";
import { transacao } from "@/lib/db/cliente";
import { classificarPausaNoBanco, type ErroClassificar } from "@/lib/dominio/pausas-rh";
import { type EntradaClassificar, entradaClassificar } from "@/lib/validacao/pausas-rh";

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
