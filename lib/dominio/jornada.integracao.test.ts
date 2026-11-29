// Fechar dia (SCRUM-44) contra o banco das migrations, num PGlite em memória: manual pelo sync,
// total zero, reabertura por toque e o fechamento automático do cron. Nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { cronAutorizado } from "../auth/cron";
import { hashDoToken } from "../auth/token-tablet";
import { type Leitor, resumoAgora } from "../consultas/agora";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { type Banco, sincronizar } from "./aplicar-operacao";
import { fecharDiasAbertos, fimDoDia, horaDoFechamentoAutomatico } from "./jornada";

const { pg, db } = novoBancoDeTeste();
const banco = ((fn) => db.transaction(fn as never)) as Banco;
const leitor = db as unknown as Leitor;

const DIA = "2026-11-27";
const ONTEM = "2026-11-26";
const AGORA = new Date("2026-11-27T18:36:00Z"); // 15:36 em São Paulo
const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];
const contar = async (consulta: string) => (await um<{ n: number }>(`select count(*)::int as n from ${consulta}`)).n;

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
let seq = 0;
const TOKEN = { inj: "token-injetora", tes: "token-teste" };
const tablets: Record<string, string> = {};

const enviar = (token: string, itens: unknown[], agora = AGORA) =>
  sincronizar(banco, { token, agora, corpo: { enviadoEm: agora.toISOString(), itens } });

const resultados = async (saida: ReturnType<typeof enviar>) => {
  const { corpo } = await saida;
  return "resultados" in corpo ? corpo.resultados : [];
};

function toque(setor: "inj" | "tes", tipoRegistro: string, em = AGORA, extra: Record<string, unknown> = {}) {
  const quantidade = (extra.quantidade as number | undefined) ?? 1;
  return {
    id: uuid(),
    seq: ++seq,
    setor,
    tipo: "registro",
    ocorridoEm: em.toISOString(),
    dados: {
      registroId: uuid(),
      tipoRegistro,
      quantidade,
      natureza: quantidade === 1 ? "toque" : "ajuste",
      medidaId: 2,
      ...extra,
    },
  };
}

const fecharDia = (setor: "inj" | "mon" | "tes", dia: string, confirmouZero?: boolean, em = AGORA) => ({
  id: uuid(),
  seq: ++seq,
  setor,
  tipo: "jornada.fechar",
  ocorridoEm: em.toISOString(),
  dados: { dia, ...(confirmouZero === undefined ? {} : { confirmouZero }) },
});

const jornada = (setor: string, dia: string) =>
  um<Record<string, unknown>>(`select * from jornada where setor_id = '${setor}' and dia = '${dia}'`);

const somaDaView = async (setor: string, tipos: string[], dia = DIA) =>
  (
    await um<{ n: number }>(`
      select coalesce(sum(placas), 0)::int as n from v_producao_dia
      where setor_id = '${setor}' and dia = '${dia}' and tipo in (${tipos.map((t) => `'${t}'`).join(",")})`)
  ).n;

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: AGORA });
  const { id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'");
  for (const [setor, codigo, s] of [["inj", "TAB-INJE-01", 1], ["tes", "TAB-TEST-02", 2]] as const) {
    const { id } = await um<{ id: string }>(`
      insert into tablet (nome, setor_id, codigo, codigo_seq, criado_por)
      values ('Tablet ${codigo}', '${setor}', '${codigo}', ${s}, '${admin}') returning id`);
    tablets[setor] = id;
    await pg.exec(`insert into tablet_vinculo (tablet_id, token_hash) values ('${id}', '${hashDoToken(TOKEN[setor])}')`);
  }
}, 60_000);

afterAll(() => pg.close());

describe("fechar dia manual (CA1, CA2)", () => {
  const ultimo = new Date("2026-11-27T18:30:00Z");

  it("fecha a jornada, o lote aberto (fim_do_dia) e grava jornada.fechada; o valor do dia não muda", async () => {
    const lote = uuid();
    await enviar(TOKEN.inj, [
      toque("inj", "inj_boa2", new Date("2026-11-27T11:00:00Z"), { loteId: lote }),
      toque("inj", "inj_boa1", ultimo, { loteId: lote }),
      toque("inj", "inj_perda_cab_meio", ultimo, { loteId: lote }),
    ]);
    const antes = (await resumoAgora(AGORA, leitor)).setores.find((s) => s.setorId === "inj")!;
    const viewAntes = await somaDaView("inj", ["inj_boa2", "inj_boa1"]);
    expect(antes.valor).toBe(2);
    expect(viewAntes).toBe(2);

    const item = fecharDia("inj", DIA);
    expect(await resultados(enviar(TOKEN.inj, [item]))).toEqual([{ id: item.id, resultado: "aplicada" }]);

    expect(await jornada("inj", DIA)).toMatchObject({
      fechada_em: AGORA,
      fechamento: "manual",
      fechada_por_tablet_id: tablets.inj,
      fechada_com_zero: false,
    });
    expect(await um(`select motivo_fechamento, fechado_em from lote where id = '${lote}'`)).toEqual({
      motivo_fechamento: "fim_do_dia",
      fechado_em: AGORA,
    });
    const acao = await um<{ ator: string; tablet_id: string; depois: Record<string, unknown> }>(
      "select ator, tablet_id, depois from registro_acao where acao = 'jornada.fechada'",
    );
    expect(acao).toMatchObject({ ator: "tablet", tablet_id: tablets.inj, depois: { dia: DIA, fechamento: "manual", total: 2 } });

    const depois = (await resumoAgora(AGORA, leitor)).setores.find((s) => s.setorId === "inj")!;
    expect(depois.situacao).toBe("fechado");
    expect(depois.valor).toBe(antes.valor);
    expect(await somaDaView("inj", ["inj_boa2", "inj_boa1"])).toBe(viewAntes);
  });

  it("fechar de novo devolve aplicada e não muda hora nem autor", async () => {
    const outra = fecharDia("inj", DIA, false, new Date("2026-11-27T18:40:00Z"));
    expect(await resultados(enviar(TOKEN.inj, [outra], new Date("2026-11-27T18:41:00Z")))).toEqual([
      { id: outra.id, resultado: "aplicada" },
    ]);
    expect(await jornada("inj", DIA)).toMatchObject({ fechada_em: AGORA, fechamento: "manual" });
    expect(await contar("registro_acao where acao = 'jornada.fechada'")).toBe(1);
  });
});

describe("reabrir com um toque (CA4)", () => {
  it("um +1 depois do fechamento, no mesmo dia, é aplicado, reabre o dia e grava jornada.reaberta", async () => {
    const depois = new Date("2026-11-27T19:00:00Z");
    const item = toque("inj", "inj_boa2", depois);
    expect(await resultados(enviar(TOKEN.inj, [item], depois))).toEqual([{ id: item.id, resultado: "aplicada" }]);
    expect(await jornada("inj", DIA)).toMatchObject({ fechada_em: null, fechamento: null, fechada_por_tablet_id: null });
    expect(await um("select ator, entidade from registro_acao where acao = 'jornada.reaberta'")).toEqual({
      ator: "tablet",
      entidade: "jornada",
    });
    // O lote de antes fechou no fim do dia: o toque abre outro, não é recusado.
    expect(await contar("lote where setor_id = 'inj' and fechado_em is null")).toBe(1);
    expect(await somaDaView("inj", ["inj_boa2", "inj_boa1"])).toBe(3);
  });
});

describe("total zero (CA3)", () => {
  it("dia com total zero sem confirmouZero é rejeitado; com confirmouZero fecha com fechada_com_zero", async () => {
    const lote = uuid();
    await enviar(TOKEN.tes, [
      toque("tes", "tes_pacote", AGORA, { loteId: lote, placasNoPacote: 10 }),
      toque("tes", "tes_pacote", AGORA, { loteId: lote, placasNoPacote: 10, quantidade: -1 }),
    ]);
    expect(await somaDaView("tes", ["tes_pacote"])).toBe(0);

    const sem = fecharDia("tes", DIA);
    expect(await resultados(enviar(TOKEN.tes, [sem]))).toEqual([
      { id: sem.id, resultado: "rejeitada", motivo: "falta_confirmar_zero" },
    ]);
    expect(await jornada("tes", DIA)).toMatchObject({ fechada_em: null });

    const com = fecharDia("tes", DIA, true);
    expect(await resultados(enviar(TOKEN.tes, [com]))).toEqual([{ id: com.id, resultado: "aplicada" }]);
    expect(await jornada("tes", DIA)).toMatchObject({ fechamento: "manual", fechada_com_zero: true });
  });

  it("dia sem nenhum registro não cria jornada: sem confirmação é rejeitado, com confirmação não faz nada", async () => {
    const um1 = fecharDia("tes", ONTEM);
    const dois = fecharDia("tes", ONTEM, true);
    const r = await resultados(enviar(TOKEN.tes, [um1, dois]));
    expect(r.map((x) => x.resultado)).toEqual(["rejeitada", "aplicada"]);
    expect(await contar(`jornada where setor_id = 'tes' and dia = '${ONTEM}'`)).toBe(0);
  });

  it("dia depois de hoje é dado_invalido", async () => {
    const item = fecharDia("tes", "2026-11-28", true);
    expect((await resultados(enviar(TOKEN.tes, [item])))[0]).toMatchObject({ motivo: "dado_invalido" });
  });
});

describe("fechamento automático (CA5, CA6)", () => {
  it("fecha as jornadas abertas de dias anteriores com a hora do último registro e não toca em hoje", async () => {
    // Ontem: dois toques (o último às 23:50 em São Paulo). Hoje a Injetora está aberta (foi reaberta).
    await enviar(TOKEN.inj, [
      toque("inj", "inj_boa2", new Date("2026-11-26T14:00:00Z")),
      toque("inj", "inj_boa2", new Date("2026-11-27T02:50:00Z")),
    ]);
    expect(await jornada("inj", ONTEM)).toMatchObject({ fechada_em: null });

    const { fechados, invalidar } = await fecharDiasAbertos(banco, AGORA);
    expect(fechados).toEqual([
      { setorId: "inj", dia: ONTEM, fechadaEm: "2026-11-27T02:50:00.000Z", comZero: false },
    ]);
    expect(invalidar).toEqual(["dia:inj:2026-11-26", "mes:inj:2026-11", "pausas:2026-11-26"]);
    expect(await jornada("inj", ONTEM)).toMatchObject({
      fechamento: "automatico",
      fechada_em: new Date("2026-11-27T02:50:00Z"),
      fechada_por_tablet_id: null,
    });
    expect(await jornada("inj", DIA)).toMatchObject({ fechada_em: null });
    expect(await um("select ator from registro_acao where acao = 'jornada.fechada' and ator = 'sistema'")).toEqual({
      ator: "sistema",
    });
    // O lote de ontem não fica aberto.
    expect(await contar(`lote where setor_id = 'inj' and dia = '${ONTEM}' and fechado_em is null`)).toBe(0);

    const antes = await um("select * from jornada where setor_id = 'inj' and dia = '2026-11-26'");
    expect(await fecharDiasAbertos(banco, AGORA)).toEqual({ fechados: [], invalidar: [] });
    expect(await um("select * from jornada where setor_id = 'inj' and dia = '2026-11-26'")).toEqual(antes);
  });

  it("hora do fechamento automático: último registro, senão abertura, senão 23:59:59 em São Paulo", () => {
    const ultimo = new Date("2026-11-26T20:00:00Z");
    const aberta = new Date("2026-11-26T10:00:00Z");
    expect(horaDoFechamentoAutomatico(ONTEM, ultimo, aberta)).toEqual(ultimo);
    expect(horaDoFechamentoAutomatico(ONTEM, null, aberta)).toEqual(aberta);
    expect(horaDoFechamentoAutomatico(ONTEM, null, null)).toEqual(fimDoDia(ONTEM));
    expect(fimDoDia(ONTEM).toISOString()).toBe("2026-11-27T02:59:59.000Z");
  });

  it("a rota só passa com Authorization: Bearer do CRON_SECRET (CA6)", () => {
    expect(cronAutorizado("Bearer segredo-do-cron", "segredo-do-cron")).toBe(true);
    expect(cronAutorizado(null, "segredo-do-cron")).toBe(false);
    expect(cronAutorizado("Bearer outro", "segredo-do-cron")).toBe(false);
    expect(cronAutorizado("segredo-do-cron", "segredo-do-cron")).toBe(false);
    // Sem CRON_SECRET configurado, ninguém passa.
    expect(cronAutorizado("Bearer ", undefined)).toBe(false);
    expect(cronAutorizado("Bearer qualquer", "")).toBe(false);
  });
});
