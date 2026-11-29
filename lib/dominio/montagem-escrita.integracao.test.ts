// Escritas do painel de Mesas e das Operadoras (SCRUM-53, SCRUM-55) contra o banco das migrations, num
// PGlite em memória. Tablet e operadoras de teste; nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Banco } from "../auth/banco";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { executarAcaoMontagem } from "./montagem-escrita";

const { pg, db } = novoBancoDeTeste();
const banco = ((fn) => db.transaction(fn as never)) as Banco;

const DIA = "2026-11-27";
const AGORA = new Date("2026-11-27T18:36:00Z"); // 15:36 em São Paulo
const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];
const todos = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows;
const contar = async (consulta: string) => (await um<{ n: number }>(`select count(*)::int as n from ${consulta}`)).n;
const versao = async () => Number((await um<{ v: string }>("select versao as v from setor_estado where setor_id = 'mon'")).v);

let n = 0;
const uuid = () => `00000000-0000-4000-9000-${String(++n).padStart(12, "0")}`;

let tabletId: string;
let vinculoId: string;
const mesas: Record<number, string> = {};

const executar = (corpo: Record<string, unknown>, agora = AGORA) =>
  executarAcaoMontagem(banco, { corpo: { id: uuid(), ...corpo }, tabletId, vinculoId, agora });

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: AGORA });
  const { id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'");
  ({ id: tabletId } = await um<{ id: string }>(`
    insert into tablet (nome, setor_id, codigo, codigo_seq, criado_por)
    values ('Tablet TAB-MONT-01', 'mon', 'TAB-MONT-01', 1, '${admin}') returning id`));
  ({ id: vinculoId } = await um<{ id: string }>(`
    insert into tablet_vinculo (tablet_id, token_hash) values ('${tabletId}', 'hash-de-teste') returning id`));
  for (const m of await todos<{ id: string; numero: number }>("select id, numero from mesa")) mesas[m.numero] = m.id;
}, 60_000);

afterAll(() => pg.close());

describe("operadora.criar (SCRUM-55 CA2, CA3, CA6)", () => {
  const joana = uuid();

  it("cria a operadora ativa, grava operadora.criada e sobe a versão da Montagem", async () => {
    const antes = await versao();
    const saida = await executar({ acao: "operadora.criar", operadoraId: joana, nome: "  Joana " });
    expect(saida).toEqual({ status: 200, corpo: { ok: true, versao: `${DIA}:${antes + 1}` } });
    expect(await um(`select nome, ativa from operadora where id = '${joana}'`)).toEqual({ nome: "Joana", ativa: true });
    expect(await um(`select ator, tablet_id, entidade_id, depois from registro_acao where acao = 'operadora.criada'`)).toEqual({
      ator: "tablet",
      tablet_id: tabletId,
      entidade_id: joana,
      depois: { nome: "Joana", ativa: true },
    });
  });

  it("o mesmo clique duas vezes (mesmo id) cria uma só; outro id com a mesma operadora também não duplica", async () => {
    const id = uuid();
    const corpo = { id, acao: "operadora.criar", operadoraId: uuid(), nome: "Helena" };
    const [a, b] = [
      await executarAcaoMontagem(banco, { corpo, tabletId, vinculoId, agora: AGORA }),
      await executarAcaoMontagem(banco, { corpo, tabletId, vinculoId, agora: AGORA }),
    ];
    expect(a.corpo.ok && b.corpo.ok).toBe(true);
    expect(await contar("operadora where nome = 'Helena'")).toBe(1);
    const outroId = await executar({ acao: "operadora.criar", operadoraId: corpo.operadoraId, nome: "Helena" });
    expect(outroId.corpo.ok).toBe(true);
    expect(await contar("operadora where nome = 'Helena'")).toBe(1);
    expect(await contar("registro_acao where acao = 'operadora.criada'")).toBe(2);
  });

  it("nome repetido de operadora ativa (sem diferenciar maiúsculas) é nome_repetido; vazio é dado_invalido", async () => {
    const antes = await versao();
    expect(await executar({ acao: "operadora.criar", operadoraId: uuid(), nome: "helena" })).toEqual({
      status: 409,
      corpo: { ok: false, erro: "nome_repetido" },
    });
    expect(await executar({ acao: "operadora.criar", operadoraId: uuid(), nome: "   " })).toEqual({
      status: 400,
      corpo: { ok: false, erro: "dado_invalido" },
    });
    expect(await contar("operadora where lower(nome) = 'helena'")).toBe(1);
    expect(await versao()).toBe(antes);
    // Recusa não deixa rastro em operacao_tablet.
    expect(await contar("operacao_tablet where tipo = 'operadora.criar'")).toBe(3);
  });
});

describe("mesa.operadora e mesa.medida (SCRUM-53 CA2, CA3)", () => {
  it("troca a operadora da mesa 3 com registro antes/depois; as placas já contadas não mudam", async () => {
    const { id: joana } = await um<{ id: string }>("select id from operadora where nome = 'Joana'");
    const antes = await versao();
    const saida = await executar({ acao: "mesa.operadora", mesaId: mesas[3], operadoraId: joana });
    expect(saida.corpo).toEqual({ ok: true, versao: `${DIA}:${antes + 1}` });
    expect(await um(`select operadora_id from mesa where numero = 3`)).toEqual({ operadora_id: joana });
    expect(await um(`select antes, depois from registro_acao where acao = 'mesa.operadora_alterada'`)).toEqual({
      antes: { numero: 3, operadora_id: null },
      depois: { numero: 3, operadora_id: joana },
    });
    // Sem mudança: não grava nem sobe a versão.
    await executar({ acao: "mesa.operadora", mesaId: mesas[3], operadoraId: joana });
    expect(await versao()).toBe(antes + 1);
    expect(await contar("registro_acao where acao = 'mesa.operadora_alterada'")).toBe(1);
  });

  it("troca a medida e aceita null; operadora, medida ou mesa inexistente é nao_encontrado", async () => {
    expect((await executar({ acao: "mesa.medida", mesaId: mesas[3], medidaId: 2 })).corpo.ok).toBe(true);
    expect(await um(`select medida_id from mesa where numero = 3`)).toEqual({ medida_id: 2 });
    expect(await um(`select antes, depois from registro_acao where acao = 'mesa.medida_alterada'`)).toEqual({
      antes: { numero: 3, medida_id: null },
      depois: { numero: 3, medida_id: 2 },
    });
    expect((await executar({ acao: "mesa.medida", mesaId: mesas[4], medidaId: 99 })).status).toBe(404);
    expect((await executar({ acao: "mesa.operadora", mesaId: mesas[4], operadoraId: uuid() })).status).toBe(404);
    expect((await executar({ acao: "mesa.medida", mesaId: uuid(), medidaId: 2 })).corpo).toEqual({
      ok: false,
      erro: "nao_encontrado",
    });
  });
});

describe("mesa.criar (SCRUM-53 CA7)", () => {
  it("cria a mesa 7 sem operadora e sem medida; dois toques com a mesma mesa não criam duas", async () => {
    const mesaId = uuid();
    const [a, b] = [
      await executar({ acao: "mesa.criar", mesaId }),
      await executar({ acao: "mesa.criar", mesaId }),
    ];
    expect(a.corpo.ok && b.corpo.ok).toBe(true);
    expect(await um(`select numero, operadora_id, medida_id, ativa from mesa where id = '${mesaId}'`)).toEqual({
      numero: 7,
      operadora_id: null,
      medida_id: null,
      ativa: true,
    });
    expect(await contar("mesa")).toBe(7);
    expect(await um("select entidade_id, depois from registro_acao where acao = 'mesa.criada'")).toEqual({
      entidade_id: mesaId,
      depois: { numero: 7, operadora_id: null, medida_id: null },
    });
  });

  it("duas mesas novas ao mesmo tempo ganham números diferentes", async () => {
    const [a, b] = await Promise.all([
      executar({ acao: "mesa.criar", mesaId: uuid() }),
      executar({ acao: "mesa.criar", mesaId: uuid() }),
    ]);
    expect(a.corpo.ok && b.corpo.ok).toBe(true);
    expect((await todos<{ numero: number }>("select numero from mesa where numero > 7 order by numero")).map((m) => m.numero)).toEqual([8, 9]);
  });
});

describe("mesa.corrigir (SCRUM-53 CA6)", () => {
  it("de 44 para 40 grava −4 na operadora e na medida da mesa, com o motivo no registro_acao", async () => {
    const { id: joana } = await um<{ id: string }>("select id from operadora where nome = 'Joana'");
    const { id: jornada } = await um<{ id: string }>(
      `insert into jornada (setor_id, dia, aberta_em) values ('mon', '${DIA}', '${DIA}T11:00:00Z') returning id`,
    );
    await pg.exec(`insert into registro_producao (id, setor_id, dia, jornada_id, tipo, natureza, quantidade, placas,
        medida_id, mesa_id, operadora_id, origem, tablet_id, ocorrido_em)
      values ('${uuid()}', 'mon', '${DIA}', '${jornada}', 'mon_placa', 'toque', 44, 44, 2, '${mesas[3]}', '${joana}',
        'tablet', '${tabletId}', '${DIA}T12:00:00Z')`);

    const antes = await versao();
    const saida = await executar({ acao: "mesa.corrigir", mesaId: mesas[3], quantidade: 40, motivo: " contou a mais " });
    expect(saida.corpo).toEqual({ ok: true, versao: `${DIA}:${antes + 1}` });
    const ajuste = await um<Record<string, unknown>>(
      `select id, natureza, quantidade, placas, operadora_id, medida_id, origem, tablet_id from registro_producao
       where mesa_id = '${mesas[3]}' and natureza = 'ajuste'`,
    );
    expect(ajuste).toMatchObject({
      natureza: "ajuste",
      quantidade: -4,
      placas: -4,
      operadora_id: joana,
      medida_id: 2,
      origem: "tablet",
      tablet_id: tabletId,
    });
    expect(
      await um(`select sum(placas)::int as n from registro_producao where mesa_id = '${mesas[3]}' and dia = '${DIA}'`),
    ).toEqual({ n: 40 });
    expect(await um("select entidade, entidade_id, antes, depois from registro_acao where acao = 'registro.corrigido'")).toEqual({
      entidade: "registro_producao",
      entidade_id: ajuste.id,
      antes: { mesa: 3, dia: DIA, quantidade: 44 },
      depois: { mesa: 3, dia: DIA, quantidade: 40, diferenca: -4, motivo: "contou a mais", operadora_id: joana, medida_id: 2 },
    });
  });

  it("diferença 0 não grava; motivo vazio ou número negativo é dado_invalido", async () => {
    const linhas = await contar("registro_producao");
    const antes = await versao();
    expect((await executar({ acao: "mesa.corrigir", mesaId: mesas[3], quantidade: 40, motivo: "igual" })).corpo.ok).toBe(true);
    expect((await executar({ acao: "mesa.corrigir", mesaId: mesas[3], quantidade: 30, motivo: "  " })).status).toBe(400);
    expect((await executar({ acao: "mesa.corrigir", mesaId: mesas[3], quantidade: -1, motivo: "x" })).status).toBe(400);
    expect(await contar("registro_producao")).toBe(linhas);
    expect(await versao()).toBe(antes);
  });

  it("mesa sem operadora ou sem medida com diferença é mesa_sem_configuracao", async () => {
    expect(await executar({ acao: "mesa.corrigir", mesaId: mesas[5], quantidade: 3, motivo: "botão" })).toEqual({
      status: 409,
      corpo: { ok: false, erro: "mesa_sem_configuracao" },
    });
  });
});

describe("operadora.remover (SCRUM-55 CA4, CA5)", () => {
  it("desativa, solta das mesas e mantém o que ela contou; nada é apagado", async () => {
    const { id: joana } = await um<{ id: string }>("select id from operadora where nome = 'Joana'");
    await pg.exec(`update mesa set operadora_id = '${joana}' where numero = 4`);
    const placas = await um(`select sum(placas)::int as n from registro_producao where operadora_id = '${joana}'`);

    const saida = await executar({ acao: "operadora.remover", operadoraId: joana });
    expect(saida.corpo.ok).toBe(true);
    expect(await um(`select ativa, desativada_em is not null as desativada from operadora where id = '${joana}'`)).toEqual({
      ativa: false,
      desativada: true,
    });
    expect(await contar(`mesa where operadora_id = '${joana}'`)).toBe(0);
    expect(await um("select antes, depois from registro_acao where acao = 'operadora.removida'")).toEqual({
      antes: { nome: "Joana", ativa: true, mesas: [3, 4] },
      depois: { ativa: false, mesas: [] },
    });
    expect(await um(`select sum(placas)::int as n from registro_producao where operadora_id = '${joana}'`)).toEqual(placas);

    // Remover de novo não faz nada; operadora desconhecida é nao_encontrado; o nome volta a poder ser usado.
    expect((await executar({ acao: "operadora.remover", operadoraId: joana })).corpo.ok).toBe(true);
    expect(await contar("registro_acao where acao = 'operadora.removida'")).toBe(1);
    expect((await executar({ acao: "operadora.remover", operadoraId: uuid() })).status).toBe(404);
    expect((await executar({ acao: "operadora.criar", operadoraId: uuid(), nome: "joana" })).corpo.ok).toBe(true);
  });

  it("ação desconhecida ou corpo sem id é dado_invalido", async () => {
    expect((await executar({ acao: "mesa.apagar", mesaId: mesas[1] })).status).toBe(400);
    expect(
      (await executarAcaoMontagem(banco, { corpo: { acao: "mesa.criar", mesaId: uuid() }, tabletId, vinculoId })).status,
    ).toBe(400);
  });
});
