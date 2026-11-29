// Estoque e Ordens de Produção (SCRUM-58 CA4 a CA6, CA8; SCRUM-75 CA5–CA7; SCRUM-76 CA3–CA7) contra o banco das
// migrations, num PGlite em memória. Pacotes entram pelo sync do tablet do Teste; o resto pelas funções de escrita.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { pacotesPorDia } from "@/lib/dominio/estoque";

import type { Tx } from "../auth/banco";
import { hashDoToken } from "../auth/token-tablet";
import type { Leitor } from "../consultas/agora";
import { lerPedidosEEstoque, pedidosEEstoqueDe } from "../consultas/pedidos";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { type Banco, sincronizar } from "./aplicar-operacao";
import {
  ajustarEstoque,
  cancelarOP,
  criarOP,
  definirMinimos,
  editarOP,
  expedirOP,
  instanteDaExpedicao,
} from "./estoque-escrita";

const { pg, db } = novoBancoDeTeste();
const banco = ((fn) => db.transaction(fn as never)) as Banco;
const emTx = <T>(fn: (tx: Tx) => Promise<T>) => db.transaction((tx) => fn(tx as unknown as Tx));

const AGORA = new Date("2026-11-10T12:49:57Z"); // ter 10/11 09:49:57 em São Paulo
const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];
const contar = async (consulta: string) => (await um<{ n: number }>(`select count(*)::int as n from ${consulta}`)).n;

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
let seq = 0;
const TOKEN = "token-teste-estoque";
let admin: string;
let autor: { usuarioId: string };

const M3 = 2; // medida_id de 3 m
const M4 = 3; // 4 m

const saldoDe = async (medidaId: number) =>
  um<{ fisico: number; reservado: number; placas: number }>(`
    select coalesce(sum(pacotes),0)::int as fisico, coalesce(sum(reservado),0)::int as reservado,
           coalesce(sum(placas),0)::int as placas from estoque_movimento where medida_id = ${medidaId}`);
const opDe = (id: string) =>
  um<{ numero: number; estado: string; pacotes_reservados: number; pacotes_expedidos: number; expedida_em: Date | null }>(
    `select * from ordem_producao where id = '${id}'`,
  );

/** Pacotes de 3 m pelo sync do tablet do Teste, um por segundo antes de `em`. */
async function pacotes(quantos: number, loteId: string, em: Date, placasNoPacote = 10) {
  const itens = Array.from({ length: quantos }, (_, i) => ({
    id: uuid(),
    seq: ++seq,
    setor: "tes",
    tipo: "registro",
    ocorridoEm: new Date(em.getTime() - (quantos - i) * 1000).toISOString(),
    dados: { registroId: uuid(), quantidade: 1, natureza: "toque", tipoRegistro: "tes_pacote", loteId, medidaId: M3, placasNoPacote },
  }));
  const saida = await sincronizar(banco, {
    token: TOKEN,
    agora: em,
    corpo: { enviadoEm: em.toISOString(), appVersao: "teste", itens },
  });
  expect(saida.status).toBe(200);
  const resultados = "resultados" in saida.corpo ? saida.corpo.resultados.map((r) => r.resultado) : [];
  expect(resultados).toEqual(itens.map(() => "aplicada"));
}

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: AGORA });
  ({ id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'"));
  autor = { usuarioId: admin };
  const { id } = await um<{ id: string }>(`
    insert into tablet (nome, setor_id, codigo, codigo_seq, criado_por)
    values ('Tablet Teste', 'tes', 'TAB-TEST-01', 1, '${admin}') returning id`);
  await pg.exec(`insert into tablet_vinculo (tablet_id, token_hash) values ('${id}', '${hashDoToken(TOKEN)}')`);
}, 60_000);

afterAll(() => pg.close());

describe("reserva automática e estado da OP (SCRUM-58 CA4)", () => {
  const opId = uuid();
  const loteId = uuid();

  it("OP aberta de 10 com 4 disponíveis: nasce com 4 reservados, em produção", async () => {
    const r = await emTx((tx) => ajustarEstoque(tx, { id: uuid(), medidaId: M3, pacotes: 4, placas: 40, motivo: "TESTE carga" }, autor, AGORA));
    expect(r).toEqual({ ok: true, tipo: "saldo_inicial", repetido: false });
    const c = await emTx((tx) =>
      criarOP(tx, { id: opId, cliente: null, medidaId: M3, pedidos: 10, dataEntrega: "2026-12-01", observacao: null }, autor, AGORA),
    );
    expect(c).toMatchObject({ ok: true, numero: 1 });
    expect(await opDe(opId)).toMatchObject({ estado: "em_producao", pacotes_reservados: 4 });
  });

  it("entram 6 pacotes de 3 m: reservados 10, Concluída, eventos de reserva e disponível 0", async () => {
    await pacotes(6, loteId, AGORA);
    expect(await opDe(opId)).toMatchObject({ estado: "concluida", pacotes_reservados: 10 });
    expect(await contar(`op_evento where op_id = '${opId}' and tipo = 'reserva'`)).toBe(7);
    expect(await contar(`op_evento where op_id = '${opId}' and tipo = 'atendida'`)).toBe(1);
    const s = await saldoDe(M3);
    expect(s.fisico - s.reservado).toBe(0);
    expect(s.fisico).toBe(10);
  });

  it("a reserva vai primeiro para a entrega mais próxima", async () => {
    const tarde = uuid();
    const cedo = uuid();
    await emTx((tx) => criarOP(tx, { id: tarde, cliente: "B", medidaId: M3, pedidos: 2, dataEntrega: null, observacao: null }, autor, AGORA));
    await emTx((tx) =>
      criarOP(tx, { id: cedo, cliente: "A", medidaId: M3, pedidos: 2, dataEntrega: "2026-11-15", observacao: null }, autor, AGORA),
    );
    await pacotes(3, loteId, new Date(AGORA.getTime() + 60_000));
    expect((await opDe(cedo)).pacotes_reservados).toBe(2);
    expect((await opDe(tarde)).pacotes_reservados).toBe(1);
    // Cancela as duas para não atrapalhar os testes seguintes; a reserva solta fica disponível.
    expect(await emTx((tx) => cancelarOP(tx, cedo, autor, AGORA))).toEqual({ ok: true });
    expect(await emTx((tx) => cancelarOP(tx, tarde, autor, AGORA))).toEqual({ ok: true });
    expect(await opDe(cedo)).toMatchObject({ estado: "cancelada", pacotes_reservados: 0 });
    const s = await saldoDe(M3);
    expect(s.fisico - s.reservado).toBe(3);
  });

  it("um −1 que deixaria o disponível negativo libera da última OP", async () => {
    // Zera o disponível com uma OP nova e tira um pacote pelo ajuste.
    const ultima = uuid();
    await emTx((tx) => criarOP(tx, { id: ultima, cliente: null, medidaId: M3, pedidos: 3, dataEntrega: null, observacao: null }, autor, AGORA));
    expect((await opDe(ultima)).pacotes_reservados).toBe(3);
    await emTx((tx) => ajustarEstoque(tx, { id: uuid(), medidaId: M3, pacotes: -1, placas: -10, motivo: "TESTE quebra" }, autor, AGORA));
    expect((await opDe(ultima)).pacotes_reservados).toBe(2);
    expect(await emTx((tx) => cancelarOP(tx, ultima, autor, AGORA))).toEqual({ ok: true });
  });
});

describe("expedição (SCRUM-58 CA5, SCRUM-76 CA3, CA4)", () => {
  it("expedir 10 grava −10 no físico e no reservado, soma nos expedidos e preenche expedida_em", async () => {
    const { id: opId } = await um<{ id: string }>("select id from ordem_producao where numero = 1");
    const antes = await saldoDe(M3);
    const idem = uuid();
    const r = await emTx((tx) => expedirOP(tx, { id: idem, opId, pacotes: 10, dia: "2026-11-10" }, autor, AGORA));
    expect(r).toEqual({ ok: true, repetido: false });
    expect(await um(`select tipo, pacotes, reservado, placas from estoque_movimento where id = '${idem}'`)).toEqual({
      tipo: "expedicao",
      pacotes: -10,
      reservado: -10,
      placas: -100,
    });
    expect(await opDe(opId)).toMatchObject({ pacotes_expedidos: 10, pacotes_reservados: 0, estado: "concluida" });
    expect((await opDe(opId)).expedida_em).toEqual(AGORA);
    expect((await saldoDe(M3)).fisico).toBe(antes.fisico - 10);
    // Duplo clique: o mesmo idem não grava de novo.
    expect(await emTx((tx) => expedirOP(tx, { id: idem, opId, pacotes: 10, dia: "2026-11-10" }, autor, AGORA))).toEqual({
      ok: true,
      repetido: true,
    });
    expect(await contar(`estoque_movimento where op_id = '${opId}' and tipo = 'expedicao'`)).toBe(1);
    expect(await contar(`registro_acao where acao = 'op.expedida'`)).toBe(1);
  });

  it("expedir mais do que o reservado (ou o físico) é recusado e nada é gravado", async () => {
    const opId = uuid();
    await emTx((tx) => criarOP(tx, { id: opId, cliente: null, medidaId: M4, pedidos: 5, dataEntrega: null, observacao: null }, autor, AGORA));
    const antes = await contar("estoque_movimento");
    expect(await emTx((tx) => expedirOP(tx, { id: uuid(), opId, pacotes: 1, dia: "2026-11-10" }, autor, AGORA))).toEqual({
      ok: false,
      erro: "acima_do_reservado",
    });
    expect(await contar("estoque_movimento")).toBe(antes);
    await emTx((tx) => cancelarOP(tx, opId, autor, AGORA));
  });

  it("expedição de um dia anterior grava o meio-dia daquele dia", () => {
    expect(instanteDaExpedicao("2026-11-09", AGORA).toISOString()).toBe("2026-11-09T15:00:00.000Z");
    expect(instanteDaExpedicao("2026-11-10", AGORA)).toBe(AGORA);
  });
});

describe("ajuste com motivo e estoque não negativo (SCRUM-58 CA6, SCRUM-76 CA5–CA7)", () => {
  it("sem motivo: a função recusa e o CHECK do banco também", async () => {
    expect(await emTx((tx) => ajustarEstoque(tx, { id: uuid(), medidaId: M3, pacotes: 1, placas: 10, motivo: "  " }, autor, AGORA))).toEqual({
      ok: false,
      erro: "motivo_vazio",
    });
    await expect(
      pg.exec(`insert into estoque_movimento (tipo, medida_id, pacotes, placas, ocorrido_em) values ('ajuste', 2, 1, 10, now())`),
    ).rejects.toThrow(/estoque_movimento_motivo_check/);
  });

  it("com motivo grava quem fez e entra no saldo", async () => {
    const antes = await saldoDe(M3);
    const id = uuid();
    expect(await emTx((tx) => ajustarEstoque(tx, { id, medidaId: M3, pacotes: 2, placas: 19, motivo: "contagem" }, autor, AGORA))).toMatchObject({
      ok: true,
      tipo: "ajuste",
    });
    expect(await um(`select usuario_id, motivo from estoque_movimento where id = '${id}'`)).toEqual({ usuario_id: admin, motivo: "contagem" });
    expect(await saldoDe(M3)).toMatchObject({ fisico: antes.fisico + 2, placas: antes.placas + 19 });
    expect(await contar(`registro_acao where acao = 'estoque.ajustado' and usuario_id = '${admin}'`)).toBeGreaterThan(0);
  });

  it("ajuste negativo maior que o físico é recusado sem gravar", async () => {
    const s = await saldoDe(M3);
    const antes = await contar("estoque_movimento");
    expect(
      await emTx((tx) => ajustarEstoque(tx, { id: uuid(), medidaId: M3, pacotes: -(s.fisico + 1), placas: 0, motivo: "x" }, autor, AGORA)),
    ).toEqual({ ok: false, erro: "estoque_negativo" });
    expect(await contar("estoque_movimento")).toBe(antes);
  });

  it("saldo inicial numa medida sem dados: 384 de 5 m", async () => {
    const r = await emTx((tx) => ajustarEstoque(tx, { id: uuid(), medidaId: 4, pacotes: 384, placas: 3840, motivo: "carga inicial" }, autor, AGORA));
    expect(r).toMatchObject({ ok: true, tipo: "saldo_inicial" });
    const dados = await lerPedidosEEstoque(db as unknown as Leitor, AGORA);
    expect(dados.medidas.find((m) => m.id === 4)).toMatchObject({ disponivel: 384, situacao: "ok" });
  });
});

describe("editar e cancelar OP (SCRUM-75 CA5–CA7)", () => {
  it("Nova OP: próximo número, evento criada, registro_acao; idem repetido devolve a mesma", async () => {
    const id = uuid();
    const dados = { id, cliente: "Casa Azul", medidaId: M3, pedidos: 20, dataEntrega: null, observacao: null };
    const r = await emTx((tx) => criarOP(tx, dados, autor, AGORA));
    if (!r.ok) throw new Error(r.erro);
    expect(await emTx((tx) => criarOP(tx, dados, autor, AGORA))).toMatchObject({ ok: true, numero: r.numero, repetido: true });
    expect(await contar(`ordem_producao where id = '${id}'`)).toBe(1);
    expect(await contar(`op_evento where op_id = '${id}' and tipo = 'criada'`)).toBe(1);
    expect(await contar(`registro_acao where acao = 'op.criada' and entidade_id = '${id}'`)).toBe(1);
    expect(await emTx((tx) => criarOP(tx, { ...dados, id: uuid(), pedidos: 0 }, autor, AGORA))).toEqual({ ok: false, erro: "pacotes_invalidos" });
  });

  it("reduzir pedidos abaixo do reservado libera a diferença; cancelar libera tudo", async () => {
    const { id } = await um<{ id: string }>("select id from ordem_producao where cliente = 'Casa Azul'");
    const reservados = (await opDe(id)).pacotes_reservados;
    expect(reservados).toBeGreaterThan(2);
    const base = { id, cliente: "Casa Azul", medidaId: M3, dataEntrega: "2026-12-20", observacao: "urgente" };
    expect(await emTx((tx) => editarOP(tx, { ...base, pedidos: 2 }, autor, AGORA))).toEqual({ ok: true, mudou: true });
    expect(await opDe(id)).toMatchObject({ pacotes_reservados: 2, estado: "concluida" });
    expect(await contar(`registro_acao where acao = 'op.editada' and entidade_id = '${id}'`)).toBe(1);
    expect(await emTx((tx) => editarOP(tx, { ...base, pedidos: 2 }, autor, AGORA))).toEqual({ ok: true, mudou: false });
    expect(await emTx((tx) => cancelarOP(tx, id, autor, AGORA))).toEqual({ ok: true });
    expect(await opDe(id)).toMatchObject({ pacotes_reservados: 0, estado: "cancelada" });
    expect(await emTx((tx) => cancelarOP(tx, id, autor, AGORA))).toEqual({ ok: false, erro: "ja_cancelada" });
  });

  it("OP com expedição não cancela nem troca de medida", async () => {
    const { id } = await um<{ id: string }>("select id from ordem_producao where numero = 1");
    expect(await emTx((tx) => cancelarOP(tx, id, autor, AGORA))).toEqual({ ok: false, erro: "com_expedicao" });
    expect(
      await emTx((tx) => editarOP(tx, { id, cliente: null, medidaId: M4, pedidos: 10, dataEntrega: null, observacao: null }, autor, AGORA)),
    ).toEqual({ ok: false, erro: "medida_com_expedicao" });
  });
});

describe("mínimos (SCRUM-74 CA5)", () => {
  it("grava o mínimo, registra quem e a situação muda", async () => {
    expect(await emTx((tx) => definirMinimos(tx, [{ medidaId: 4, minimo: 400 }, { medidaId: 1, minimo: null }], autor))).toEqual({
      ok: true,
      alteradas: 1,
    });
    expect(await um("select estoque_minimo_pacotes as m from medida where id = 4")).toEqual({ m: 400 });
    expect(await contar(`registro_acao where acao = 'estoque.minimo_alterado'`)).toBe(1);
    const dados = await lerPedidosEEstoque(db as unknown as Leitor, AGORA);
    expect(dados.medidas.find((m) => m.id === 4)?.situacao).toBe("abaixo_do_minimo");
    expect(dados.medidas.find((m) => m.id === 1)?.situacao).toBe("sem_dados");
  });
});

describe("pedidosEEstoque com o exemplo do protótipo (SCRUM-58 CA8, SCRUM-76 CA1)", () => {
  // Banco novo: 384 pacotes de 3 m (36, 33, 25, 23, 27 nos 5 dias com embalagem e 12 hoje, mais o saldo inicial).
  const outro = novoBancoDeTeste();
  const leitor = outro.db as unknown as Leitor;
  let jornada: string;

  beforeAll(async () => {
    await aplicarMigrations(outro.pg);
    await semearBanco(outro.db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: AGORA });
    const { id: adm } = (await outro.pg.query<{ id: string }>("select id from usuario where papel = 'admin'")).rows[0];
    const dias: [string, number, string][] = [
      ["2026-11-03", 36, "20:00"],
      ["2026-11-04", 33, "20:00"],
      ["2026-11-05", 25, "20:00"],
      ["2026-11-06", 23, "20:00"],
      ["2026-11-09", 27, "20:00"],
      ["2026-11-10", 12, "12:45"],
    ];
    await outro.pg.exec(`insert into estoque_movimento (tipo, medida_id, pacotes, placas, motivo, usuario_id, ocorrido_em)
      values ('saldo_inicial', 2, 228, 2280, 'TESTE saldo', '${adm}', '2026-11-02T12:00:00Z')`);
    for (const [dia, pacotes, hora] of dias) {
      ({ id: jornada } = (
        await outro.pg.query<{ id: string }>(
          `insert into jornada (setor_id, dia, aberta_em, origem) values ('tes', '${dia}', '${dia}T10:00:00Z', 'rh') returning id`,
        )
      ).rows[0]);
      const registro = uuid();
      await outro.pg.exec(`
        insert into registro_producao (id, setor_id, dia, jornada_id, tipo, natureza, quantidade, placas, ciclos, medida_id, origem, usuario_id, ocorrido_em)
        values ('${registro}', 'tes', '${dia}', '${jornada}', 'tes_pacote', 'toque', ${pacotes}, ${pacotes * 10}, 0, 2, 'rh', '${adm}', '${dia}T${hora}:41Z')`);
      await outro.pg.exec(`insert into estoque_movimento (tipo, medida_id, pacotes, placas, registro_id, ocorrido_em)
        values ('entrada', 2, ${pacotes}, ${pacotes * 10}, '${registro}', '${dia}T${hora}:41Z')`);
    }
  }, 60_000);

  afterAll(() => outro.pg.close());

  it("disponível 384, 144 em 7 dias, média 28,8 e hoje 42%", async () => {
    const dados = await pedidosEEstoqueDe(leitor, AGORA);
    const m3 = dados.medidas.find((m) => m.id === 2);
    expect(m3).toMatchObject({ disponivel: 384, placas: 3840, situacao: "ok" });
    expect(dados.medidas.filter((m) => m.id !== 2).map((m) => m.situacao)).toEqual(["sem_dados", "sem_dados", "sem_dados"]);
    const p = pacotesPorDia(dados.entradasPorDia, dados.dia);
    expect(p.total).toBe(144);
    expect(p.media).toBeCloseTo(28.8);
    expect(Math.round(p.pctHoje ?? 0)).toBe(42);
    expect(dados.ultimaEntradaHoje).toEqual([{ medidaId: 2, em: "2026-11-10T12:45:41.000Z" }]);
    expect(dados.versao).toMatch(/^[\w-]{16}$/);
  });

  it("movimentações: hoje com hora e origem, depois uma linha por dia", async () => {
    const dados = await lerPedidosEEstoque(leitor, AGORA);
    const entradas = dados.movimentacoes.filter((m) => m.tipo === "entrada");
    expect(entradas.map((m) => m.pacotes)).toEqual([12, 27, 23, 25, 33, 36]);
    expect(entradas[0]).toMatchObject({ soDia: false, detalhe: "Pacotes finalizados · Tablet Teste/Embalagem", medidaIds: [2] });
    expect(entradas[1]).toMatchObject({ soDia: true, detalhe: "Pacotes finalizados no dia", dia: "2026-11-09" });
  });
});
