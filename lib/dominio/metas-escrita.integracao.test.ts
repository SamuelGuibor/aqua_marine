// salvarMetasNoBanco contra o banco das migrations, num PGlite em memória (SCRUM-51 CA2, CA3, CA7). Nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Tx } from "../auth/banco";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { diasUteisDoMesNoBanco, salvarMetasNoBanco } from "./metas-escrita";

const { pg, db } = novoBancoDeTeste();
const tx = db as unknown as Tx;
const DIA10 = new Date("2026-11-10T15:00:00Z");
const DIA09 = new Date("2026-11-09T15:00:00Z");
let rh: string;
const linhas = async <T>(sql: string) => (await pg.query<T>(sql)).rows;

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: DIA09 });
  [{ id: rh }] = await linhas<{ id: string }>(
    `insert into usuario (nome, papel, senha_hash) values ('RH de teste', 'rh', 'x') returning id`,
  );
});

afterAll(async () => {
  await pg.close();
});

describe("salvarMetasNoBanco", () => {
  it("meta nova vale a partir de hoje e a linha antiga não muda (CA2)", async () => {
    const r = await salvarMetasNoBanco(tx, { diasUteis: 21, porSetor: { inj: 300 }, porMedida: {} }, { usuarioId: rh }, DIA10);
    expect(r.ok).toBe(true);
    const l = await linhas<{ placas_dia: number; vigente_de: string }>(
      `select placas_dia, vigente_de::text from meta_setor where setor_id = 'inj' order by vigente_de`,
    );
    expect(l.map((x) => x.placas_dia)).toEqual([270, 300]);
    expect(l[1].vigente_de).toBe("2026-11-10");
  });

  it("duas vezes no mesmo dia deixa uma linha e duas ações com antes e depois (CA3)", async () => {
    await salvarMetasNoBanco(tx, { diasUteis: 21, porSetor: { mon: 280 }, porMedida: {} }, { usuarioId: rh }, DIA10);
    await salvarMetasNoBanco(tx, { diasUteis: 21, porSetor: { mon: 290 }, porMedida: {} }, { usuarioId: rh }, DIA10);
    const l = await linhas<{ placas_dia: number }>(
      `select placas_dia from meta_setor where setor_id = 'mon' and vigente_de = '2026-11-10'`,
    );
    expect(l).toEqual([{ placas_dia: 290 }]);
    const a = await linhas<{ antes: { placasDia: number }; depois: { placasDia: number }; usuario_id: string }>(
      `select antes, depois, usuario_id from registro_acao where acao = 'meta.alterada' and entidade_id = 'mon' order by id`,
    );
    expect(a.map((x) => [x.antes.placasDia, x.depois.placasDia])).toEqual([[270, 280], [280, 290]]);
    expect(a.every((x) => x.usuario_id === rh)).toBe(true);
  });

  it("recusa dias úteis fora do limite e medida inexistente, sem gravar nada", async () => {
    expect(await salvarMetasNoBanco(tx, { diasUteis: 5, porSetor: { tes: 400 }, porMedida: {} }, { usuarioId: rh }, DIA10)).toEqual({
      ok: false,
      erro: "dias_uteis_invalidos",
    });
    expect(await salvarMetasNoBanco(tx, { diasUteis: 21, porSetor: {}, porMedida: { "99": 50 } }, { usuarioId: rh }, DIA10)).toEqual({
      ok: false,
      erro: "medida_invalida",
    });
    const l = await linhas(`select 1 from meta_setor where setor_id = 'tes' and vigente_de = '2026-11-10'`);
    expect(l).toHaveLength(0);
  });

  it("guarda a meta por tamanho e muda os dias úteis com registro", async () => {
    await salvarMetasNoBanco(tx, { diasUteis: 20, porSetor: {}, porMedida: { "2": 120 } }, { usuarioId: rh }, DIA10);
    const m = await linhas<{ placas_dia: number }>(`select placas_dia from meta_medida where medida_id = 2`);
    expect(m).toEqual([{ placas_dia: 120 }]);
    const d = await linhas<{ dias_uteis: number }>(`select dias_uteis from calendario_mes where ano = 2026 and mes = 11`);
    expect(d[0].dias_uteis).toBe(20);
    expect(await linhas(`select 1 from registro_acao where acao = 'dias_uteis.alterados'`)).toHaveLength(1);
  });

  it("mês sem linha é criado com segunda a sexta (CA7)", async () => {
    expect(await diasUteisDoMesNoBanco(tx, 2027, 1)).toBe(21);
    expect(await linhas(`select 1 from calendario_mes where ano = 2027 and mes = 1`)).toHaveLength(1);
  });
});
