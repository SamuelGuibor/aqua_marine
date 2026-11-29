// Correção, lançamento e revisão de um registro (SCRUM-73) contra o banco das migrations, num PGlite em memória.
import { getTableName } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { semearDesempenho } from "../db/semear-desempenho-teste";
import type { Tx } from "../auth/banco";
import type { Leitor } from "../consultas/agora";
import { AGORA_DESEMPENHO, DIAS_DESEMPENHO, HOJE_DESEMPENHO } from "../exemplos/desempenho-dados";
import { aplicarCorrecao, diferencas, marcarRevisado, type PedidoCorrecao } from "./correcoes";
import { criarOP, somasDaMedida } from "./estoque-escrita";
import type { SetorId } from "./tablets";

const { pg, db } = novoBancoDeTeste();
const leitor = db as unknown as Leitor;
const tx = db as unknown as Tx;

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("../db/cliente", () => ({ dbLeitura: () => leitor }));

const { lerDesempenho, lerRegistroDoDia } = await import("../consultas/desempenho");
const { historicoDoSetor, lerDadosDoHistorico } = await import("../consultas/historico");

const semCache = { db: leitor, lerFechados: (s: SetorId, de: string, ate: string) => lerDadosDoHistorico(s, de, ate, leitor) };
const um = async <T>(q: string) => (await pg.query<T>(q)).rows[0];
let admin: string;
let n = 0;
const novoId = () => `20000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const ctx = () => ({ usuarioId: admin, agora: new Date(AGORA_DESEMPENHO), hoje: HOJE_DESEMPENHO });

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: new Date(AGORA_DESEMPENHO) });
  await semearDesempenho(pg, DIAS_DESEMPENHO);
  ({ id: admin } = await um<{ id: string }>("select id::text as id from usuario where papel = 'admin' limit 1"));
}, 60_000);

afterAll(() => pg.close());

/** O pedido com os totais atuais do registro (o formulário já preenchido). */
async function pedidoDoRegistro(setorId: SetorId, dia: string, mudar: (p: PedidoCorrecao) => void, motivo = "Toques esquecidos") {
  const r = await lerRegistroDoDia(setorId, dia, HOJE_DESEMPENHO, leitor);
  const hora = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - 3 * 3600_000).toISOString().slice(11, 16) : null);
  const p: PedidoCorrecao = {
    id: novoId(),
    setorId,
    dia,
    motivo,
    inicio: r.semHorario ? null : hora(r.inicio),
    termino: r.semHorario ? null : hora(r.termino),
    totais: {
      inj: r.totais.inj.map((x) => ({ ...x, perdas: { ...x.perdas } })),
      mon: r.totais.mon.map((x) => ({ medidaId: x.medidaId, operadoraId: x.operadoraId, placas: x.placas })),
      tes: r.totais.tes.map((x) => ({ ...x })),
      ...(setorId === "mon" ? { operadoras: r.totais.operadoras } : {}),
    },
  };
  mudar(p);
  return p;
}

const contar = async (onde: string) => Number((await um<{ n: number }>(`select count(*)::int as n from ${onde}`)).n);

describe("diferenças (regra pura)", () => {
  it("só o que mudou vira linha, com o sinal da diferença", () => {
    const { linhas, antes, depois } = diferencas(
      "tes",
      [
        { tipo: "tes_pacote", medidaId: 2, operadoraId: null, quantidade: 15, placas: 150 },
        { tipo: "tes_defeito_caninho", medidaId: 2, operadoraId: null, quantidade: 4, placas: 0 },
      ],
      { tes: [{ medidaId: 2, pacotes: 14, placasPorPacote: 10, caninho: 4, cabecote: 1 }] },
      () => "3 m",
    );
    expect(linhas.map((l) => [l.tipo, l.quantidade, l.placas])).toEqual([
      ["tes_pacote", -1, -10],
      ["tes_defeito_cabecote", 1, 0],
    ]);
    expect(antes).toEqual({ "3 m · pacotes": 15, "3 m · embaladas": 150, "3 m · cabeçote": 0 });
    expect(depois).toEqual({ "3 m · pacotes": 14, "3 m · embaladas": 140, "3 m · cabeçote": 1 });
  });

  it("pacote que troca de tamanho tira o antigo e põe o novo (quantidade nunca é 0)", () => {
    const { linhas } = diferencas(
      "tes",
      [{ tipo: "tes_pacote", medidaId: 1, operadoraId: null, quantidade: 10, placas: 80 }],
      { tes: [{ medidaId: 1, pacotes: 10, placasPorPacote: 10, caninho: 0, cabecote: 0 }] },
      () => "2 m",
    );
    expect(linhas.map((l) => [l.quantidade, l.placas])).toEqual([[-10, -80], [10, 100]]);
  });
});

describe("corrigir um registro no banco", () => {
  it("sem motivo não grava nada (CA4)", async () => {
    const antes = await contar("registro_producao");
    const p = await pedidoDoRegistro("inj", "2026-11-09", (x) => (x.totais.inj![1].boas = 250), "   ");
    expect(await aplicarCorrecao(tx, p, ctx())).toEqual({ ok: false, erro: "motivo_vazio" });
    expect(await contar("registro_producao")).toBe(antes);
    expect(await contar("correcao_registro where dia = '2026-11-09'")).toBe(0);
  });

  it("grava a correção, linhas compensatórias e o registro de ação; nada antigo muda (CA4 e CA5)", async () => {
    const toques = (await pg.query("select id, quantidade, placas from registro_producao where setor_id = 'inj' and dia = '2026-11-09' order by id")).rows;
    const p = await pedidoDoRegistro("inj", "2026-11-09", (x) => {
      x.totais.inj![1].boas = 250; // 3 m: 248 → 250
      x.totais.inj![1].perdas.inj_perda_can_total = 1; // 2 → 1
    });
    const r = await aplicarCorrecao(tx, p, ctx());
    expect(r).toMatchObject({ ok: true, tipo: "correcao", repetido: false, mexeuEmPacotes: false });
    expect(r.ok && r.invalidar).toEqual(["dia:inj:2026-11-09", "mes:inj:2026-11"]);

    const cab = await um<{ usuario_id: string; motivo: string; antes: Record<string, unknown>; depois: Record<string, unknown> }>(
      `select usuario_id::text, motivo, antes, depois from correcao_registro where id = '${p.id}'`,
    );
    expect(cab).toMatchObject({ usuario_id: admin, motivo: "Toques esquecidos" });
    expect(cab.antes).toMatchObject({ "3 m · boas": 248, "3 m · caninho total": 2 });
    expect(cab.depois).toMatchObject({ "3 m · boas": 250, "3 m · caninho total": 1 });
    const novas = (await pg.query<{ tipo: string; natureza: string; origem: string; quantidade: number; ciclos: number }>(
      `select tipo, natureza, origem, quantidade, ciclos from registro_producao where correcao_id = '${p.id}' order by tipo`,
    )).rows;
    expect(novas).toEqual([
      { tipo: "inj_boa2", natureza: "correcao", origem: "rh", quantidade: 2, ciclos: 4 },
      { tipo: "inj_perda_can_total", natureza: "correcao", origem: "rh", quantidade: -1, ciclos: -1 },
    ]);
    // Os toques originais continuam iguais.
    const depoisToques = (await pg.query("select id, quantidade, placas from registro_producao where setor_id = 'inj' and dia = '2026-11-09' and correcao_id is null order by id")).rows;
    expect(depoisToques).toEqual(toques);
    const acao = await um<{ acao: string; usuario_id: string }>(`select acao, usuario_id::text from registro_acao where entidade_id = '${p.id}'`);
    expect(acao).toEqual({ acao: "registro.corrigido", usuario_id: admin });

    // O registro, a célula, os números do topo e o histórico leem o valor novo, com a origem da Administração.
    const reg = await lerRegistroDoDia("inj", "2026-11-09", HOJE_DESEMPENHO, leitor);
    expect(reg).toMatchObject({ valor: 278, origem: "rh" });
    expect(reg.origens).toContain("Lançado pela Administração");
    expect(reg.correcoes).toHaveLength(1);
    const d = await lerDesempenho("mes", HOJE_DESEMPENHO, semCache);
    expect(d.celulas["inj:2026-11-09"]).toMatchObject({ valor: 278, origem: "rh" });
    expect(d.numeros.placas).toBe(4642);
    const h = await historicoDoSetor("inj", "2026-11-09", "2026-11-09", null, { agora: new Date(AGORA_DESEMPENHO), ...semCache });
    expect(h.dias[0].valorDoDia).toBe(278);
  });

  it("o mesmo id duas vezes grava uma vez só", async () => {
    const p = await pedidoDoRegistro("inj", "2026-11-06", (x) => (x.totais.inj![2].vazios = 7));
    await aplicarCorrecao(tx, p, ctx());
    const total = await contar("registro_producao");
    expect(await aplicarCorrecao(tx, p, ctx())).toMatchObject({ ok: true, repetido: true });
    expect(await contar("registro_producao")).toBe(total);
  });

  it("o id repetido é conferido depois da trava do setor (dois envios simultâneos: repetido, não erro)", async () => {
    // Anota a ordem das tabelas lidas: a trava (`setor_estado ... for update`) vem antes da busca do id.
    const lidas: string[] = [];
    const espiao = new Proxy(tx, {
      get(alvo, nome, receptor) {
        if (nome !== "select") return Reflect.get(alvo, nome, receptor);
        return (...args: Parameters<Tx["select"]>) => {
          const consulta = alvo.select(...args);
          const from = consulta.from.bind(consulta);
          return Object.assign(consulta, {
            from: (t: Parameters<typeof from>[0]) => {
              lidas.push(getTableName(t as Parameters<typeof getTableName>[0]));
              return from(t);
            },
          });
        };
      },
    });
    const p = await pedidoDoRegistro("inj", "2026-11-05", (x) => (x.totais.inj![2].vazios += 1));
    expect(await aplicarCorrecao(espiao, p, ctx())).toMatchObject({ ok: true, repetido: false });
    expect(lidas.indexOf("setor_estado")).toBeGreaterThanOrEqual(0);
    expect(lidas.indexOf("setor_estado")).toBeLessThan(lidas.indexOf("correcao_registro"));

    // Dois envios ao mesmo tempo, cada um na sua transação: um grava, o outro volta "repetido".
    const q = await pedidoDoRegistro("inj", "2026-11-05", (x) => (x.totais.inj![2].vazios += 1));
    const rs = await Promise.all([1, 2].map(() => db.transaction((t) => aplicarCorrecao(t as unknown as Tx, q, ctx()))));
    expect(rs.map((r) => r.ok && r.repetido).toSorted()).toEqual([false, true]);
    expect(await contar(`correcao_registro where id = '${q.id}'`)).toBe(1);
  });

  it("sem mudança é recusado; dia de hoje também", async () => {
    const p = await pedidoDoRegistro("tes", "2026-11-04", () => {});
    expect(await aplicarCorrecao(tx, p, ctx())).toEqual({ ok: false, erro: "sem_mudanca" });
    expect(await aplicarCorrecao(tx, { ...p, dia: HOJE_DESEMPENHO, id: novoId() }, ctx())).toEqual({ ok: false, erro: "dia_invalido" });
  });

  it("corrigir pacotes mexe no estoque", async () => {
    await pg.exec(`insert into estoque_movimento (tipo, medida_id, pacotes, placas, motivo, ocorrido_em) values ('saldo_inicial', 2, 10, 100, 'saldo de teste', now())`);
    const p = await pedidoDoRegistro("tes", "2026-11-04", (x) => (x.totais.tes![1].pacotes = 34)); // 3 m: 33 → 34
    const r = await aplicarCorrecao(tx, p, ctx());
    expect(r).toMatchObject({ ok: true, mexeuEmPacotes: true });
    expect(r.ok && r.invalidar).toEqual(["dia:tes:2026-11-04", "mes:tes:2026-11", "estoque", "op"]);
    const mov = await um<{ pacotes: number; placas: number; usuario_id: string }>(
      `select m.pacotes, m.placas, m.usuario_id::text from estoque_movimento m join registro_producao r on r.id = m.registro_id where r.correcao_id = '${p.id}'`,
    );
    expect(mov).toEqual({ pacotes: 1, placas: 10, usuario_id: admin });
    // Tirar mais pacotes do que o estoque tem é recusado.
    const tirar = await pedidoDoRegistro("tes", "2026-11-03", (x) => (x.totais.tes![1].pacotes = 0));
    expect(await aplicarCorrecao(tx, tirar, ctx())).toEqual({ ok: false, erro: "sem_saldo" });
  });

  it("corrigir pacotes para menos refaz as reservas: o reservado nunca passa do físico (auditoria A1)", async () => {
    const p = await pedidoDoRegistro("tes", "2026-11-04", (x) => (x.totais.tes![1].pacotes = 33)); // 3 m: 34 → 33
    const m = p.totais.tes![1].medidaId;
    const antes = await somasDaMedida(tx, m);
    // Uma OP que reserva todo o físico da medida.
    const op = await criarOP(tx, { id: novoId(), cliente: null, medidaId: m, pedidos: antes.pacotes, dataEntrega: null, observacao: null }, { usuarioId: admin }, new Date(AGORA_DESEMPENHO));
    expect(op).toMatchObject({ ok: true });
    expect((await somasDaMedida(tx, m)).reservado).toBe(antes.pacotes);

    expect(await aplicarCorrecao(tx, p, ctx())).toMatchObject({ ok: true, mexeuEmPacotes: true });
    const depois = await somasDaMedida(tx, m);
    expect(depois.pacotes).toBe(antes.pacotes - 1);
    expect(depois.reservado).toBe(depois.pacotes);

    // Para mais: o pacote novo vai para a OP que ainda pede.
    const mais = await pedidoDoRegistro("tes", "2026-11-04", (x) => (x.totais.tes![1].pacotes = 34)); // 33 → 34
    expect(await aplicarCorrecao(tx, mais, ctx())).toMatchObject({ ok: true });
    expect(await somasDaMedida(tx, m)).toMatchObject({ pacotes: antes.pacotes, reservado: antes.pacotes });
  });

  it("lançar um dia sem dados, sem horário (CA6)", async () => {
    const p = await pedidoDoRegistro("mon", "2026-11-02", (x) => {
      x.totais.mon![1].placas = 300; // 3 m
      x.totais.operadoras = 3;
    }, "Tablet sem bateria");
    expect(p.inicio).toBeNull();
    const r = await aplicarCorrecao(tx, p, ctx());
    expect(r).toMatchObject({ ok: true, tipo: "lancamento" });
    const j = await um<{ origem: string; sem_horario: boolean; operadoras_informadas: number; fechamento: string }>(
      "select origem, sem_horario, operadoras_informadas, fechamento from jornada where setor_id = 'mon' and dia = '2026-11-02'",
    );
    expect(j).toEqual({ origem: "rh", sem_horario: true, operadoras_informadas: 3, fechamento: "rh" });
    expect(await contar(`registro_producao where correcao_id = '${p.id}' and natureza = 'lancamento' and origem = 'rh'`)).toBe(1);
    const acao = await um<{ acao: string }>(`select acao from registro_acao where entidade_id = '${p.id}'`);
    expect(acao.acao).toBe("dia.lancado");
    const reg = await lerRegistroDoDia("mon", "2026-11-02", HOJE_DESEMPENHO, leitor);
    expect(reg).toMatchObject({ valor: 300, semHorario: true, semDados: false });
    expect(reg.montagem).toMatchObject({ ritmo: null, operadoras: 3 });
  });

  it("corrigir o horário atualiza a jornada", async () => {
    const p = await pedidoDoRegistro("mon", "2026-11-04", (x) => {
      x.inicio = "06:30";
    });
    expect(await aplicarCorrecao(tx, p, ctx())).toMatchObject({ ok: true });
    const reg = await lerRegistroDoDia("mon", "2026-11-04", HOJE_DESEMPENHO, leitor);
    expect(reg.inicio).toBe("2026-11-04T09:30:00.000Z");
  });

  it("correção só do horário também põe o escudo da Administração (CA5)", async () => {
    const dia = "2026-11-06";
    const antes = await lerDesempenho("mes", HOJE_DESEMPENHO, semCache);
    expect(antes.celulas[`tes:${dia}`].origem).toBe("tablet");
    const linhas = await contar("registro_producao");
    const p = await pedidoDoRegistro("tes", dia, (x) => {
      x.termino = "18:10";
    });
    expect(await aplicarCorrecao(tx, p, ctx())).toMatchObject({ ok: true, tipo: "correcao" });
    // Nenhuma linha nova: só a jornada e o cabeçalho da correção.
    expect(await contar("registro_producao")).toBe(linhas);
    const d = await lerDesempenho("mes", HOJE_DESEMPENHO, semCache);
    expect(d.celulas[`tes:${dia}`].origem).toBe("rh");
    expect(d.celulas[`tes:${dia}`].origens).toContain("Lançado pela Administração");
    const reg = await lerRegistroDoDia("tes", dia, HOJE_DESEMPENHO, leitor);
    expect(reg.origem).toBe("rh");
    const h = await historicoDoSetor("tes", dia, dia, null, { agora: new Date(AGORA_DESEMPENHO), ...semCache });
    expect(h.dias[0].origens).toContain("Lançado pelo RH");
  });

  it("Marcar como revisado zera o Para revisar daquele dia (CA7)", async () => {
    await pg.exec(`insert into jornada (setor_id, dia, fechada_em, fechamento, fechada_com_zero, origem)
      values ('mon', '2026-11-07', '2026-11-07T21:00:00Z', 'automatico', true, 'tablet')`);
    const antes = await historicoDoSetor("mon", "2026-11-07", "2026-11-07", null, { agora: new Date(AGORA_DESEMPENHO), ...semCache });
    expect(antes.resumo.montagem!.paraRevisar).toBe(1);
    expect(await marcarRevisado(tx, { setorId: "mon", dia: "2026-11-07" }, ctx())).toEqual({
      ok: true,
      invalidar: ["dia:mon:2026-11-07", "mes:mon:2026-11"],
    });
    const depois = await historicoDoSetor("mon", "2026-11-07", "2026-11-07", null, { agora: new Date(AGORA_DESEMPENHO), ...semCache });
    expect(depois.resumo.montagem!.paraRevisar).toBe(0);
    expect(await marcarRevisado(tx, { setorId: "mon", dia: "2026-11-07" }, ctx())).toEqual({ ok: false, erro: "nada_a_revisar" });
    expect(await contar("registro_acao where acao = 'jornada.revisada'")).toBe(1);
  });
});
