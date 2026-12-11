// Admin › Botões ESP32 (SCRUM-89) contra o banco das migrations, num PGlite em memória: CA2 a CA5 e CA7, com a
// rota de pulsos do SCRUM-88. Nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { dadosDosBotoes } from "../consultas/botoes";
import { type RegistroParaAdmin, registroParaAdmin } from "../consultas/registro";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { receberPulsos } from "../dominio/pulsos";
import type { Banco, Tx } from "./banco";
import {
  criarBotaoNoBanco,
  editarBotaoNoBanco,
  gerarNovoTokenNoBanco,
  mudarAtivoDoBotaoNoBanco,
} from "./cadastro-botoes";
import { conferirTokenDoBotao } from "./token-botao";

const { pg, db } = novoBancoDeTeste();
const banco = ((fn) => db.transaction(fn as never)) as Banco;
const leitor = db as unknown as Tx;

const SEGREDO = "segredo-so-de-teste-com-mais-de-32-caracteres";
const AGORA = new Date("2026-11-27T18:36:00Z");

const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];
const todos = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows;
const contar = async (consulta: string) => (await um<{ n: number }>(`select count(*)::int as n from ${consulta}`)).n;
const versao = async () =>
  Number((await um<{ v: string } | undefined>("select versao as v from setor_estado where setor_id = 'mon'"))?.v ?? 0);

let admin: string;
const mesas: Record<number, string> = {};
const autor = () => ({ usuarioId: admin, origem: { ip: "10.0.0.1", userAgent: "teste" } });

const criar = (nome: string, mesa: number | null, porta: string | null = null) =>
  banco((tx) =>
    criarBotaoNoBanco(tx, { nome, mesaId: mesa === null ? null : mesas[mesa], porta }, autor(), SEGREDO, AGORA),
  );

async function criado(nome: string, mesa: number | null, porta: string | null = null) {
  const r = await criar(nome, mesa, porta);
  if (!r.ok) throw new Error(r.erro);
  return r;
}

let seq = 0;
/** Cada aperto 31 s depois do anterior (a trava do botão é de 30 s). */
const horaDoAperto = (n: number) => new Date(AGORA.getTime() + n * 31_000);
const apertar = (token: string, atrasoMs = 0) => {
  seq += 1;
  return receberPulsos(banco, {
    token,
    corpo: [{ boot_id: 1, seq, atraso_ms: atrasoMs }],
    segredo: SEGREDO,
    agora: horaDoAperto(seq),
  });
};

/** O registro de ações usa o relógio do banco: o teste marca a hora para ela caber na linha do tempo dos apertos. */
const marcarHora = (acao: string, em: Date) =>
  pg.exec(`update registro_acao set ocorrido_em = '${em.toISOString()}' where acao = '${acao}'`);

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: AGORA });
  ({ id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'"));
  for (const m of await todos<{ id: string; numero: number }>("select id, numero from mesa")) mesas[m.numero] = m.id;
  const { id: ana } = await um<{ id: string }>("insert into operadora (nome) values ('TESTE Ana') returning id");
  await pg.exec(`update mesa set operadora_id = '${ana}', medida_id = 2 where numero <= 3`);
});

afterAll(() => pg.close());

describe("criar (CA2, CA3, CA7)", () => {
  it("cria uma linha, devolve o token daquele botão, registra quem fez sem o token e sobe a versão", async () => {
    const v = await versao();
    const r = await criado("  Botão da mesa 1 ", 1, "1");
    expect(await todos("select nome, mesa_id, porta, ativo, token_versao, criado_por from botao_esp32")).toEqual([
      { nome: "Botão da mesa 1", mesa_id: mesas[1], porta: 1, ativo: true, token_versao: 1, criado_por: admin },
    ]);
    expect(conferirTokenDoBotao(r.token, SEGREDO)).toEqual({ botaoId: r.botaoId, versao: 1 });
    expect(await versao()).toBe(v + 1);
    const acao = await um<Record<string, unknown>>("select * from registro_acao where acao = 'botao.criado'");
    expect(acao).toMatchObject({
      ator: "usuario",
      usuario_id: admin,
      entidade: "botao_esp32",
      entidade_id: r.botaoId,
      antes: null,
      depois: { nome: "Botão da mesa 1", mesa: 1, porta: 1 },
    });
    expect(acao.ocorrido_em).toBeInstanceOf(Date);
    // O token não fica em tabela nenhuma.
    const linhas = await todos("select * from registro_acao union all select * from registro_acao");
    expect(JSON.stringify(linhas)).not.toContain(r.token);
    expect(JSON.stringify(await todos("select * from botao_esp32"))).not.toContain(r.token.split(".")[2]);
  });

  it("recusa mesa que já tem botão, mesa que não existe, nome vazio e porta ruim, sem gravar nada", async () => {
    const [botoes, acoes] = [await contar("botao_esp32"), await contar("registro_acao")];
    expect(await criar("Segundo", 1)).toEqual({ ok: false, erro: "mesa_ocupada" });
    expect(await criar("   ", 2)).toEqual({ ok: false, erro: "nome_vazio" });
    expect(await criar("x".repeat(61), 2)).toEqual({ ok: false, erro: "nome_vazio" });
    expect(await criar("Porta", 2, "0")).toEqual({ ok: false, erro: "porta_invalida" });
    expect(await criar("Porta", 2, "abc")).toEqual({ ok: false, erro: "porta_invalida" });
    for (const mesaId of ["00000000-0000-4000-8000-000000000000", "xx"]) {
      expect(
        await banco((tx) => criarBotaoNoBanco(tx, { nome: "Mesa", mesaId, porta: null }, autor(), SEGREDO)),
      ).toEqual({ ok: false, erro: "mesa_invalida" });
    }
    expect(await banco((tx) => criarBotaoNoBanco(tx, { nome: "Sem segredo", mesaId: null, porta: null }, autor(), null))).toEqual(
      { ok: false, erro: "sem_segredo" },
    );
    expect(await contar("botao_esp32")).toBe(botoes);
    expect(await contar("registro_acao")).toBe(acoes);
  });

  it("o índice do banco segura dois botões na mesma mesa mesmo fora da regra", async () => {
    await expect(
      pg.exec(`insert into botao_esp32 (nome, mesa_id, criado_por) values ('Direto', '${mesas[1]}', '${admin}')`),
    ).rejects.toThrow("botao_esp32_mesa_id_idx");
  });

  it("a lista de mesas diz qual já tem botão", async () => {
    const { mesas: lidas, botoes } = await dadosDosBotoes(leitor);
    expect(lidas.map((m) => [m.numero, m.botaoId !== null])).toEqual([
      [1, true],
      [2, false],
      [3, false],
      [4, false],
      [5, false],
      [6, false],
    ]);
    expect(botoes[0]).toMatchObject({ nome: "Botão da mesa 1", mesaNumero: 1, porta: 1, ultimoHeartbeatEm: null });
  });
});

describe("token novo, desativar e reativar (CA4, CA5, CA7)", () => {
  let botao: { botaoId: string; token: string };
  beforeAll(async () => {
    botao = await criado("Botão da mesa 2", 2);
  });

  it("gerar token sobe a versão: o antigo passa a dar 401 e o novo conta", async () => {
    expect((await apertar(botao.token)).status).toBe(200);
    const r = await banco((tx) => gerarNovoTokenNoBanco(tx, botao.botaoId, autor(), SEGREDO, AGORA));
    if (!r.ok) throw new Error(r.erro);
    expect(r.token).not.toBe(botao.token);
    expect(await um(`select token_versao from botao_esp32 where id = '${botao.botaoId}'`)).toEqual({ token_versao: 2 });
    expect(await apertar(botao.token)).toMatchObject({ status: 401, corpo: { erro: "token_antigo" } });
    expect((await apertar(r.token)).status).toBe(200);
    botao = { ...botao, token: r.token };
    expect(await um("select antes, depois, usuario_id from registro_acao where acao = 'botao.token_gerado'")).toEqual({
      antes: { chave: 1 },
      depois: { chave: 2 },
      usuario_id: admin,
    });
    expect(await banco((tx) => gerarNovoTokenNoBanco(tx, botao.botaoId, autor(), null))).toEqual({
      ok: false,
      erro: "sem_segredo",
    });
  });

  it("desativar recusa os pulsos; reativar desfaz; repetir não registra de novo", async () => {
    const registros = await contar("registro_producao");
    for (let i = 0; i < 2; i++) {
      expect(await banco((tx) => mudarAtivoDoBotaoNoBanco(tx, botao.botaoId, false, autor()))).toEqual({ ok: true });
    }
    expect(await um(`select ativo from botao_esp32 where id = '${botao.botaoId}'`)).toEqual({ ativo: false });
    expect(await apertar(botao.token)).toMatchObject({ status: 401, corpo: { erro: "botao_desativado" } });
    expect(await contar("registro_producao")).toBe(registros);
    const recusadoEm = horaDoAperto(seq);
    expect(await banco((tx) => mudarAtivoDoBotaoNoBanco(tx, botao.botaoId, true, autor()))).toEqual({ ok: true });
    await marcarHora("botao.desativado", new Date(recusadoEm.getTime() - 500));
    await marcarHora("botao.reativado", new Date(recusadoEm.getTime() + 500));
    // O aperto feito enquanto estava desativado chega agora (31 s depois) e não conta.
    expect(await apertar(botao.token, 31_000)).toMatchObject({
      status: 200,
      corpo: { resultados: [{ resultado: "botao_inativo" }] },
    });
    expect(await contar("registro_producao")).toBe(registros);
    expect((await apertar(botao.token)).status).toBe(200);
    expect(await contar("registro_producao")).toBe(registros + 1);
    expect(await contar("registro_acao where acao = 'botao.desativado'")).toBe(1);
    expect(await contar("registro_acao where acao = 'botao.reativado'")).toBe(1);
  });

  it("botão que não existe é nao_encontrado em todas as ações", async () => {
    for (const id of ["00000000-0000-4000-8000-000000000000", "xx"]) {
      expect(await banco((tx) => gerarNovoTokenNoBanco(tx, id, autor(), SEGREDO))).toEqual({ ok: false, erro: "nao_encontrado" });
      expect(await banco((tx) => mudarAtivoDoBotaoNoBanco(tx, id, false, autor()))).toEqual({ ok: false, erro: "nao_encontrado" });
      expect(
        await banco((tx) => editarBotaoNoBanco(tx, { botaoId: id, nome: "x", mesaId: null, porta: null }, autor())),
      ).toEqual({ ok: false, erro: "nao_encontrado" });
    }
  });
});

describe("editar nome ou mesa (CA3, CA7)", () => {
  it("trocar a mesa vale para os próximos pulsos; os já contados ficam na mesa da época", async () => {
    const reserva = await criado("Reserva", null);
    const [{ id }] = await todos<{ id: string }>("select id from botao_esp32 where nome = 'Botão da mesa 1'");
    const editar = (botaoId: string, nome: string, mesa: number | null, porta: string | null = null) =>
      banco((tx) =>
        editarBotaoNoBanco(tx, { botaoId, nome, mesaId: mesa === null ? null : mesas[mesa], porta }, autor(), AGORA),
      );

    // Mesa de outro botão é recusada.
    expect(await editar(reserva.botaoId, "Reserva", 1)).toEqual({ ok: false, erro: "mesa_ocupada" });
    // Troca pelo reserva: solta a mesa 1 e passa para ele.
    expect(await editar(id, "Botão quebrado", null)).toEqual({ ok: true });
    expect(await editar(reserva.botaoId, "Reserva", 1)).toEqual({ ok: true });
    await apertar(reserva.token);
    expect(await editar(reserva.botaoId, "Reserva", 3, "7")).toEqual({ ok: true });
    await apertar(reserva.token);
    expect(
      await todos(`
        select m.numero from registro_producao r join mesa m on m.id = r.mesa_id
        where r.botao_id = '${reserva.botaoId}' order by r.ocorrido_em`),
    ).toEqual([{ numero: 1 }, { numero: 3 }]);
    expect(
      await um(`select antes, depois from registro_acao where acao = 'botao.editado' and entidade_id = '${reserva.botaoId}'
        order by id desc limit 1`),
    ).toEqual({ antes: { mesa: 1, porta: null }, depois: { mesa: 3, porta: 7 } });
  });

  it("salvar sem mudar nada não grava ação nem sobe a versão", async () => {
    const [{ id }] = await todos<{ id: string }>("select id from botao_esp32 where nome = 'Reserva'");
    const [acoes, v] = [await contar("registro_acao"), await versao()];
    expect(
      await banco((tx) =>
        editarBotaoNoBanco(tx, { botaoId: id, nome: "Reserva", mesaId: mesas[3], porta: "7" }, autor()),
      ),
    ).toEqual({ ok: true });
    expect(await contar("registro_acao")).toBe(acoes);
    expect(await versao()).toBe(v);
  });

  it("mesa desativada que o botão já tem pode continuar; escolher uma desativada não", async () => {
    const [{ id }] = await todos<{ id: string }>("select id from botao_esp32 where nome = 'Reserva'");
    await pg.exec("update mesa set ativa = false where numero in (3, 4)");
    const editar = (mesa: number) =>
      banco((tx) => editarBotaoNoBanco(tx, { botaoId: id, nome: "Reserva 3", mesaId: mesas[mesa], porta: null }, autor()));
    expect(await editar(3)).toEqual({ ok: true });
    expect(await editar(4)).toEqual({ ok: false, erro: "mesa_invalida" });
    await pg.exec("update mesa set ativa = true where numero in (3, 4)");
  });

  it("o registro de ações mostra o nome do botão afetado", async () => {
    const r: RegistroParaAdmin = await registroParaAdmin(
      { periodo: "30", grupo: "botoes", agora: new Date(Date.now() + 60_000) },
      leitor,
    );
    expect(r.itens.length).toBeGreaterThan(0);
    expect(r.itens.every((i) => i.acao.startsWith("botao.") && typeof i.ondeNome === "string")).toBe(true);
  });
});
