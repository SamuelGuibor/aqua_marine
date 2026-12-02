"use server";
// RH · painel Metas (SCRUM-51/80): confere `exigirRH()` (rh e admin) no servidor, valida com zod, grava em
// transação (`salvarMetasNoBanco`) e invalida as leituras com `updateTag`. Sem sessão, nada é gravado.
import { updateTag } from "next/cache";

import { origemDaRequisicao } from "@/lib/auditoria/origem";
import { exigirRH } from "@/lib/auth/acesso";
import { transacao } from "@/lib/db/cliente";
import { type ErroSalvarMetas, salvarMetasNoBanco } from "@/lib/dominio/metas-escrita";
import { type EntradaSalvarMetas, entradaSalvarMetas } from "@/lib/validacao/metas";

export async function salvarMetas(
  dados: EntradaSalvarMetas,
): Promise<{ ok: true } | { ok: false; erro: ErroSalvarMetas | "dado_invalido" }> {
  const { usuarioId } = await exigirRH();
  const lido = entradaSalvarMetas.safeParse(dados);
  if (!lido.success) return { ok: false, erro: "dado_invalido" };
  const origem = await origemDaRequisicao();
  const r = await transacao((tx) => salvarMetasNoBanco(tx, lido.data, { usuarioId, origem }));
  if (!r.ok) return r;
  for (const tag of r.tags) updateTag(tag);
  return { ok: true };
}
