// Escritas de Admin › Botões ESP32 (SCRUM-89): criar, editar, gerar token novo, desativar e reativar. Cada uma
// recebe o `tx` e o autor já conferido (`exigirAdmin` fica na action), grava `registro_acao` e sobe a versão da
// Montagem (o "· botão" das mesas muda sozinho nas telas). Não existe excluir. O token é derivado do cadastro:
// aparece só no retorno de criar e de gerar, e nunca é gravado nem registrado.
import { eq } from "drizzle-orm";

import { diferenca } from "../auditoria/limpar";
import { type Origem, registrarAcao } from "../auditoria/registrar-acao";
import { botaoEsp32, mesa } from "../db/schema";
import { validarNomeDoBotao, validarPorta } from "../dominio/botoes";
import { subirVersaoDoSetor, travarSetor } from "../dominio/setor-estado";
import type { Tx } from "./banco";
import { gerarTokenDoBotao } from "./token-botao";

type Erro<E extends string> = { ok: false; erro: E };

/** Índice que segura "um botão por mesa". */
export const INDICE_MESA_DO_BOTAO = "botao_esp32_mesa_id_idx";

type Autor = { usuarioId: string; origem?: Origem };

export type DadosDoBotao = {
  nome: string;
  /** `null` = sem mesa. */
  mesaId: string | null;
  /** Número informativo ("porta 1"); vazio = sem porta. */
  porta: string | number | null;
};

export type ErroDosDados = "nome_vazio" | "mesa_ocupada" | "mesa_invalida" | "porta_invalida";

const ehUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

async function botaoDoId(tx: Tx, id: string) {
  if (!ehUuid(id)) return undefined;
  const [linha] = await tx.select().from(botaoEsp32).where(eq(botaoEsp32.id, id)).for("update");
  return linha;
}

const numeroDaMesa = async (tx: Tx, id: string | null): Promise<number | null> => {
  if (!id) return null;
  const [m] = await tx.select({ n: mesa.numero }).from(mesa).where(eq(mesa.id, id));
  return m?.n ?? null;
};

/** Nome, mesa (livre e ativa, a menos que seja a que o botão já tem) e porta. */
async function conferirDados(
  tx: Tx,
  dados: DadosDoBotao,
  atual: { id: string; mesaId: string | null } | null,
): Promise<{ ok: true; nome: string; mesaId: string | null; porta: number | null } | Erro<ErroDosDados>> {
  const nome = validarNomeDoBotao(dados?.nome);
  if (!nome.ok) return { ok: false, erro: "nome_vazio" };
  const porta = validarPorta(dados.porta);
  if (!porta.ok) return { ok: false, erro: "porta_invalida" };
  const mesaId = dados.mesaId || null;
  if (mesaId !== null && mesaId !== atual?.mesaId) {
    if (!ehUuid(mesaId)) return { ok: false, erro: "mesa_invalida" };
    const [m] = await tx.select({ ativa: mesa.ativa }).from(mesa).where(eq(mesa.id, mesaId));
    if (!m?.ativa) return { ok: false, erro: "mesa_invalida" };
    const [dono] = await tx.select({ id: botaoEsp32.id }).from(botaoEsp32).where(eq(botaoEsp32.mesaId, mesaId));
    if (dono && dono.id !== atual?.id) return { ok: false, erro: "mesa_ocupada" };
  }
  return { ok: true, nome: nome.nome, mesaId, porta: porta.porta };
}

export async function criarBotaoNoBanco(
  tx: Tx,
  dados: DadosDoBotao,
  { usuarioId, origem }: Autor,
  segredo: string | null,
  agora = new Date(),
): Promise<{ ok: true; botaoId: string; token: string } | Erro<ErroDosDados | "sem_segredo">> {
  // Sem o segredo não há token: nada é criado.
  if (!segredo) return { ok: false, erro: "sem_segredo" };
  // A linha da Montagem travada serializa com os pulsos e com outro cadastro ao mesmo tempo.
  await travarSetor(tx, "mon");
  const lido = await conferirDados(tx, dados, null);
  if (!lido.ok) return lido;

  const [novo] = await tx
    .insert(botaoEsp32)
    .values({ nome: lido.nome, mesaId: lido.mesaId, porta: lido.porta, criadoPor: usuarioId, criadoEm: agora })
    .returning({ id: botaoEsp32.id, versao: botaoEsp32.tokenVersao });
  await registrarAcao(tx, {
    acao: "botao.criado",
    ator: { tipo: "usuario", usuarioId },
    entidade: "botao_esp32",
    entidadeId: novo.id,
    depois: { nome: lido.nome, mesa: await numeroDaMesa(tx, lido.mesaId), porta: lido.porta },
    origem,
  });
  await subirVersaoDoSetor(tx, "mon", agora);
  return { ok: true, botaoId: novo.id, token: gerarTokenDoBotao(novo.id, novo.versao, segredo) };
}

/** Trocar a mesa vale para os próximos pulsos: os registros já gravados ficam na mesa da época. */
export async function editarBotaoNoBanco(
  tx: Tx,
  dados: DadosDoBotao & { botaoId: string },
  { usuarioId, origem }: Autor,
  agora = new Date(),
): Promise<{ ok: true } | Erro<ErroDosDados | "nao_encontrado">> {
  await travarSetor(tx, "mon");
  const atual = await botaoDoId(tx, dados?.botaoId);
  if (!atual) return { ok: false, erro: "nao_encontrado" };
  const lido = await conferirDados(tx, dados, atual);
  if (!lido.ok) return lido;

  const mudou = diferenca(
    { nome: atual.nome, mesa: await numeroDaMesa(tx, atual.mesaId), porta: atual.porta },
    { nome: lido.nome, mesa: await numeroDaMesa(tx, lido.mesaId), porta: lido.porta },
  );
  if (!mudou.depois) return { ok: true };

  await tx
    .update(botaoEsp32)
    .set({ nome: lido.nome, mesaId: lido.mesaId, porta: lido.porta })
    .where(eq(botaoEsp32.id, atual.id));
  await registrarAcao(tx, {
    acao: "botao.editado",
    ator: { tipo: "usuario", usuarioId },
    entidade: "botao_esp32",
    entidadeId: atual.id,
    ...mudou,
    origem,
  });
  await subirVersaoDoSetor(tx, "mon", agora);
  return { ok: true };
}

/** Sobe `token_versao`: o token atual para de valer na chamada seguinte. */
export async function gerarNovoTokenNoBanco(
  tx: Tx,
  botaoId: string,
  { usuarioId, origem }: Autor,
  segredo: string | null,
  agora = new Date(),
): Promise<{ ok: true; token: string } | Erro<"nao_encontrado" | "sem_segredo">> {
  if (!segredo) return { ok: false, erro: "sem_segredo" };
  await travarSetor(tx, "mon");
  const atual = await botaoDoId(tx, botaoId);
  if (!atual) return { ok: false, erro: "nao_encontrado" };
  const versao = atual.tokenVersao + 1;
  await tx.update(botaoEsp32).set({ tokenVersao: versao }).where(eq(botaoEsp32.id, atual.id));
  // `chave` = número da versão: o registro de ações tira qualquer campo com "token" no nome.
  await registrarAcao(tx, {
    acao: "botao.token_gerado",
    ator: { tipo: "usuario", usuarioId },
    entidade: "botao_esp32",
    entidadeId: atual.id,
    antes: { chave: atual.tokenVersao },
    depois: { chave: versao },
    origem,
  });
  await subirVersaoDoSetor(tx, "mon", agora);
  return { ok: true, token: gerarTokenDoBotao(atual.id, versao, segredo) };
}

/** Desativado, o botão tem os pulsos recusados; reativar desfaz. A mesa continua dele. */
export async function mudarAtivoDoBotaoNoBanco(
  tx: Tx,
  botaoId: string,
  ativo: boolean,
  { usuarioId, origem }: Autor,
  agora = new Date(),
): Promise<{ ok: true } | Erro<"nao_encontrado">> {
  await travarSetor(tx, "mon");
  const atual = await botaoDoId(tx, botaoId);
  if (!atual) return { ok: false, erro: "nao_encontrado" };
  // Já está assim (clique duplo): nada a registrar.
  if (atual.ativo === ativo) return { ok: true };
  await tx.update(botaoEsp32).set({ ativo }).where(eq(botaoEsp32.id, atual.id));
  await registrarAcao(tx, {
    acao: ativo ? "botao.reativado" : "botao.desativado",
    ator: { tipo: "usuario", usuarioId },
    entidade: "botao_esp32",
    entidadeId: atual.id,
    antes: { ativo: atual.ativo },
    depois: { ativo },
    origem,
  });
  await subirVersaoDoSetor(tx, "mon", agora);
  return { ok: true };
}
