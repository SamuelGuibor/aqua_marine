// Escritas do RH em RH · Pausas contra o banco das migrations, num PGlite em memória (SCRUM-78 CA3, CA4, CA5, CA7 e
// SCRUM-79 CA3 a CA6). Nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Tx } from "../auth/banco";
import { type Leitor, lerAtividade, lerVersoes, resumoAgora } from "../consultas/agora";
import { lerPausasDoRH } from "../consultas/pausas-rh";
import { lerCatalogoDePausas, lerConfigDoSetor } from "../consultas/setor";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { gravarPausasDeTeste } from "../db/pausas-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { AGORA_PAUSAS, DIA_PAUSAS, ID_CAFE_TES, ID_MOLDE_INJ, ID_SEM_MOTIVO_INJ, PAUSAS_DE_HOJE, PAUSAS_DE_ONTEM, PAUSAS_DO_MES } from "../exemplos/rh-pausas-dados";
import { resumoPausas } from "./pausas-resumo";
import { classificarPausaNoBanco, salvarMotivosERegrasNoBanco } from "./pausas-rh";

const { pg, db } = novoBancoDeTeste();
const leitor = db as unknown as Leitor;
const tx = db as unknown as Tx;
const AGORA = new Date(AGORA_PAUSAS);
const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];
let rh: string;

const motivoId = async (categoria: string, nome: string, setor: string | null) =>
  (
    await um<{ id: string }>(
      `select id from pausa_motivo where categoria_id = '${categoria}' and nome = '${nome}' and ${setor ? `setor_id = '${setor}'` : "setor_id is null"} and ativo`,
    )
  ).id;

async function resumoDeHoje() {
  const d = await lerPausasDoRH(AGORA, leitor);
  return resumoPausas(
    d.pausas.filter((p) => p.dia === DIA_PAUSAS),
    { agora: AGORA, ordem: d.config.categorias.map((c) => c.id) },
  );
}

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: AGORA });
  ({ id: rh } = await um<{ id: string }>(
    `insert into usuario (nome, papel, senha_hash) values ('RH de teste', 'rh', 'x') returning id`,
  ));
  await gravarPausasDeTeste(pg, [...PAUSAS_DO_MES, ...PAUSAS_DE_ONTEM, ...PAUSAS_DE_HOJE]);
});

afterAll(async () => {
  await pg.close();
});

describe("classificarPausaNoBanco (SCRUM-78)", () => {
  it("recusa sem motivo quando a categoria tem lista, motivo de outro setor, pausa em andamento e descrição longa", async () => {
    const base = { pausaId: ID_SEM_MOTIVO_INJ, categoriaId: "manutencao", descricao: null };
    expect(await classificarPausaNoBanco(tx, { ...base, motivoId: null }, { usuarioId: rh }, AGORA)).toEqual({
      ok: false,
      erro: "motivo_obrigatorio",
    });
    const bancada = await motivoId("manutencao", "Bancada / mesa", "mon");
    expect(await classificarPausaNoBanco(tx, { ...base, motivoId: bancada }, { usuarioId: rh }, AGORA)).toEqual({
      ok: false,
      erro: "motivo_invalido",
    });
    expect(
      await classificarPausaNoBanco(tx, { pausaId: ID_CAFE_TES, categoriaId: "outro", motivoId: null, descricao: null }, { usuarioId: rh }, AGORA),
    ).toEqual({ ok: false, erro: "em_andamento" });
    expect(
      await classificarPausaNoBanco(tx, { ...base, categoriaId: "outro", motivoId: null, descricao: "x".repeat(281) }, { usuarioId: rh }, AGORA),
    ).toEqual({ ok: false, erro: "descricao_longa" });
    expect(await um("select count(*)::int as n from registro_acao where acao = 'pausa.classificada'")).toEqual({ n: 0 });
  });

  it("grava categoria, motivo, cópia do nome, origem rh, quem e quando, descrição do RH e registro_acao (CA3); números (CA4)", async () => {
    const versaoAntes = (await resumoAgora(AGORA, leitor)).versao;
    const molde = await motivoId("manutencao", "Molde", "inj");
    const r = await classificarPausaNoBanco(
      tx,
      { pausaId: ID_SEM_MOTIVO_INJ, categoriaId: "manutencao", motivoId: molde, descricao: " conversado com o operador às 10:10 " },
      { usuarioId: rh, origem: { ip: "10.0.0.1", userAgent: "teste" } },
      AGORA,
    );
    expect(r).toEqual({ ok: true, tags: [`pausas:${DIA_PAUSAS}`, `dia:inj:${DIA_PAUSAS}`, "mes:inj:2026-11"] });
    const p = await um<Record<string, unknown>>(`select * from pausa where id = '${ID_SEM_MOTIVO_INJ}'`);
    expect(p).toMatchObject({
      categoria_id: "manutencao",
      motivo_id: molde,
      motivo_texto: "Molde",
      origem: "rh",
      classificada_por: rh,
      descricao_rh: "conversado com o operador às 10:10",
      planejada: false,
    });
    expect(p.classificada_em).toEqual(AGORA);
    const acao = await um<Record<string, unknown>>("select * from registro_acao where acao = 'pausa.classificada'");
    expect(acao).toMatchObject({ ator: "usuario", usuario_id: rh, entidade: "pausa", entidade_id: ID_SEM_MOTIVO_INJ, ip: "10.0.0.1" });
    expect(acao.antes).toMatchObject({ origem: "aviso_sem_resposta", categoriaId: null });
    expect(acao.depois).toMatchObject({ origem: "rh", categoriaId: "manutencao", motivoTexto: "Molde" });
    // A versão dos setores sobe: a tela aberta noutro aparelho busca de novo.
    expect((await resumoAgora(AGORA, leitor)).versao).not.toBe(versaoAntes);

    const r2 = await resumoDeHoje();
    expect(r2).toMatchObject({ tempoParadoMin: 86, avisos: 4, semResposta: 0 });
    expect(r2.porCategoria.sem).toBeUndefined();
    expect(r2.porCategoria.manutencao.minutos).toBe(56);
  });

  it("reclassificar como Refeição › Café tira do parado e soma nas refeições (CA5); o mês reflete (CA7)", async () => {
    const mesAntes = resumoPausas((await lerPausasDoRH(AGORA, leitor)).pausas.filter((p) => p.dia >= "2026-11-01"), { agora: AGORA });
    const cafe = await motivoId("refeicao", "Café", null);
    const r = await classificarPausaNoBanco(
      tx,
      { pausaId: ID_SEM_MOTIVO_INJ, categoriaId: "refeicao", motivoId: cafe, descricao: null },
      { usuarioId: rh },
      AGORA,
    );
    expect(r.ok).toBe(true);
    expect(await resumoDeHoje()).toMatchObject({ tempoParadoMin: 73, paradas: 4, refeicoes: 3 });
    const mesDepois = resumoPausas((await lerPausasDoRH(AGORA, leitor)).pausas.filter((p) => p.dia >= "2026-11-01"), { agora: AGORA });
    expect(mesDepois.tempoParadoMin).toBe(mesAntes.tempoParadoMin - 13);
    expect(await um("select count(*)::int as n from registro_acao where acao = 'pausa.classificada'")).toEqual({ n: 2 });
  });

  it("Outro não tem segundo passo; reclassificar uma do operador mantém a descrição dele", async () => {
    const r = await classificarPausaNoBanco(
      tx,
      { pausaId: ID_MOLDE_INJ, categoriaId: "outro", motivoId: null, descricao: "era outra coisa" },
      { usuarioId: rh },
      AGORA,
    );
    expect(r.ok).toBe(true);
    expect(await um(`select categoria_id, motivo_id, motivo_texto, descricao, descricao_rh from pausa where id = '${ID_MOLDE_INJ}'`)).toEqual({
      categoria_id: "outro",
      motivo_id: null,
      motivo_texto: null,
      descricao: "Molde de 3 m vazando água na saída",
      descricao_rh: "era outra coisa",
    });
  });
});

describe("salvarMotivosERegrasNoBanco (SCRUM-79)", () => {
  const vazio = { minutos: {}, novos: [], desativar: [] };
  const salvar = (d: Partial<Parameters<typeof salvarMotivosERegrasNoBanco>[1]>) =>
    salvarMotivosERegrasNoBanco(tx, { ...vazio, ...d }, { usuarioId: rh }, AGORA);

  it("minutos fora de 5..60 ou fora do passo de 5 são recusados e nada é gravado (CA2)", async () => {
    for (const m of [0, 65, 12]) expect(await salvar({ minutos: { inj: m } })).toEqual({ ok: false, erro: "minutos_invalidos" });
    expect(await salvar({ minutos: { inj: 10, mon: 15, tes: 15 } })).toEqual({ ok: true, tags: [], mudou: false });
    expect(await um("select count(*)::int as n from registro_acao where acao = 'pausa.regra_alterada'")).toEqual({ n: 0 });
  });

  it("Injetora em 20: setor_config, registro_acao com o valor anterior, versão e o limite que o tablet lê (CA3, CA4)", async () => {
    const versoes = await lerVersoes(leitor);
    expect(await salvar({ minutos: { inj: 20, mon: 15 } })).toEqual({ ok: true, tags: ["config:pausas"], mudou: true });
    expect(await um("select minutos_aviso_parada, atualizado_por from setor_config where setor_id = 'inj'")).toEqual({
      minutos_aviso_parada: 20,
      atualizado_por: rh,
    });
    const acao = await um<Record<string, unknown>>("select * from registro_acao where acao = 'pausa.regra_alterada'");
    expect(acao).toMatchObject({ usuario_id: rh, entidade: "setor_config", entidade_id: "inj", antes: { minutosAvisoParada: 10 }, depois: { minutosAvisoParada: 20 } });
    const depois = await lerVersoes(leitor);
    expect(depois.inj).toBe((versoes.inj ?? 0) + 1);
    expect(depois.mon).toBe(versoes.mon);
    // O tablet: o limite da parada e a configuração do setor.
    expect((await lerAtividade(DIA_PAUSAS, leitor)).inj?.minutosLimite).toBe(20);
    expect((await lerConfigDoSetor("inj", DIA_PAUSAS, leitor)).minutosAvisoParada).toBe(20);
    // A tela: "avisa depois de 20 min sem contar".
    expect((await lerPausasDoRH(AGORA, leitor)).config.minutos.inj).toBe(20);
  });

  it("+ motivo Esteira em Manutenção da Montagem: no fim da lista, só na Montagem (CA5)", async () => {
    expect(await salvar({ novos: [{ categoriaId: "manutencao", setorId: "mon", nome: " Esteira " }] })).toMatchObject({ ok: true });
    expect(await um("select setor_id, ordem, ativo from pausa_motivo where nome = 'Esteira'")).toEqual({ setor_id: "mon", ordem: 5, ativo: true });
    const mon = (await lerCatalogoDePausas("mon", leitor)).find((c) => c.id === "manutencao")!;
    expect(mon.motivos.at(-1)?.nome).toBe("Esteira");
    const inj = (await lerCatalogoDePausas("inj", leitor)).find((c) => c.id === "manutencao")!;
    expect(inj.motivos.map((m) => m.nome)).not.toContain("Esteira");
    expect(await um("select count(*)::int as n from registro_acao where acao = 'motivo.criado'")).toEqual({ n: 1 });
  });

  it("recusa nome repetido, setor em categoria de lista única, Outro e nome vazio", async () => {
    expect(await salvar({ novos: [{ categoriaId: "manutencao", setorId: "mon", nome: "esteira" }] })).toEqual({ ok: false, erro: "nome_repetido" });
    expect(await salvar({ novos: [{ categoriaId: "refeicao", setorId: "mon", nome: "Café" }] })).toEqual({ ok: false, erro: "setor_invalido" });
    expect(await salvar({ novos: [{ categoriaId: "refeicao", setorId: null, nome: "café" }] })).toEqual({ ok: false, erro: "nome_repetido" });
    expect(await salvar({ novos: [{ categoriaId: "outro", setorId: null, nome: "x" }] })).toEqual({ ok: false, erro: "categoria_invalida" });
    expect(await salvar({ novos: [{ categoriaId: "manutencao", setorId: "inj", nome: "  " }] })).toEqual({ ok: false, erro: "nome_vazio" });
  });

  it("motivo comum novo vale para os três setores", async () => {
    const antes = await lerVersoes(leitor);
    expect(await salvar({ novos: [{ categoriaId: "refeicao", setorId: null, nome: "Lanche" }] })).toMatchObject({ ok: true });
    const depois = await lerVersoes(leitor);
    for (const s of ["inj", "mon", "tes"] as const) expect(depois[s]).toBe((antes[s] ?? 0) + 1);
    expect((await lerCatalogoDePausas("tes", leitor)).find((c) => c.id === "refeicao")?.motivos.map((m) => m.nome)).toEqual(["Almoço", "Café", "Lanche"]);
  });

  it("desativar tira do tablet e do Classificar; a pausa antiga continua com o nome (CA6)", async () => {
    const compressor = await motivoId("manutencao", "Compressor / ar", "tes");
    expect(await salvar({ desativar: [compressor] })).toMatchObject({ ok: true });
    expect(await um(`select ativo from pausa_motivo where id = '${compressor}'`)).toEqual({ ativo: false });
    const tes = (await lerCatalogoDePausas("tes", leitor)).find((c) => c.id === "manutencao")!;
    expect(tes.motivos.map((m) => m.nome)).not.toContain("Compressor / ar");
    const d = await lerPausasDoRH(AGORA, leitor);
    expect(d.pausas.find((p) => p.motivoTexto === "Compressor / ar" && p.dia === DIA_PAUSAS)).toBeTruthy();
    expect(d.config.categorias.find((c) => c.id === "manutencao")!.motivos.map((m) => m.nome)).not.toContain("Compressor / ar");
    expect(await um("select count(*)::int as n from registro_acao where acao = 'motivo.desativado'")).toEqual({ n: 1 });
    // Desativado não pode ser escolhido no Classificar.
    expect(
      await classificarPausaNoBanco(tx, { pausaId: ID_MOLDE_INJ, categoriaId: "manutencao", motivoId: compressor, descricao: null }, { usuarioId: rh }, AGORA),
    ).toEqual({ ok: false, erro: "motivo_invalido" });
    // Desativado já não existe para desativar de novo.
    expect(await salvar({ desativar: [compressor] })).toEqual({ ok: false, erro: "motivo_nao_encontrado" });
  });
});
