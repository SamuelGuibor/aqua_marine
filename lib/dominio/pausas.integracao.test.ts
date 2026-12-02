// Pausas pela porta de escrita do tablet (SCRUM-47 CA3, CA4, CA6, CA8) contra o banco das migrations, num PGlite
// em memória. Tablets e tokens de teste; nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { hashDoToken } from "../auth/token-tablet";
import type { Leitor } from "../consultas/agora";
import { estadoDoSetor, lerConfigDoSetor } from "../consultas/setor";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { type Banco, sincronizar } from "./aplicar-operacao";
import type { SetorId } from "./tablets";

const { pg, db } = novoBancoDeTeste();
const banco = ((fn) => db.transaction(fn as never)) as Banco;
const leitor = db as unknown as Leitor;

const T0 = new Date("2026-11-27T18:24:00Z"); // 15:24 em São Paulo
const min = (m: number, de = T0) => new Date(de.getTime() + m * 60_000);
const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];
const contar = async (consulta: string) => (await um<{ n: number }>(`select count(*)::int as n from ${consulta}`)).n;
const versao = async (setor: string) =>
  Number((await um<{ v: string }>(`select versao as v from setor_estado where setor_id = '${setor}'`)).v);

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
let seq = 0;

const TOKEN: Record<SetorId, string> = { inj: "token-inj", mon: "token-mon", tes: "token-tes" };

function enviar(setor: SetorId, itens: unknown[], agora: Date) {
  return sincronizar(banco, {
    token: TOKEN[setor],
    agora,
    corpo: { enviadoEm: agora.toISOString(), appVersao: "teste", itens },
  });
}

const item = (setor: SetorId, tipo: string, dados: unknown, em: Date) => ({
  id: uuid(),
  seq: ++seq,
  setor,
  tipo,
  ocorridoEm: em.toISOString(),
  dados,
});

const toque = (setor: SetorId, em: Date, tipoRegistro = setor === "inj" ? "inj_boa2" : "tes_defeito_caninho") =>
  item(setor, "registro", { registroId: uuid(), tipoRegistro, quantidade: 1, natureza: "toque", medidaId: 2 }, em);

const resultado = (saida: Awaited<ReturnType<typeof enviar>>) =>
  "resultados" in saida.corpo ? saida.corpo.resultados : [];

async function motivoId(categoria: string, nome: string): Promise<string> {
  return (await um<{ id: string }>(`select id from pausa_motivo where categoria_id = '${categoria}' and nome = '${nome}'`)).id;
}

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: T0 });
  const { id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'");
  let i = 0;
  for (const setor of ["inj", "mon", "tes"] as const) {
    i++;
    const codigo = `TAB-PAUS-0${i}`;
    const { id } = await um<{ id: string }>(`
      insert into tablet (nome, setor_id, codigo, codigo_seq, criado_por)
      values ('Tablet ${codigo}', '${setor}', '${codigo}', ${i}, '${admin}') returning id`);
    await pg.exec(`insert into tablet_vinculo (tablet_id, token_hash) values ('${id}', '${hashDoToken(TOKEN[setor])}')`);
  }
}, 60_000);

afterAll(() => pg.close());

describe("pausa.iniciar e pausa.encerrar (CA3, CA4)", () => {
  const pausaId = uuid();
  let iniciar: ReturnType<typeof item>;

  it("grava a pausa manual com categoria, motivo, motivo_texto, planejada e descrição", async () => {
    await enviar("inj", [toque("inj", T0)], T0);
    const antes = await versao("inj");
    iniciar = item(
      "inj",
      "pausa.iniciar",
      {
        pausaId,
        origem: "operador",
        categoriaId: "manutencao",
        motivoId: await motivoId("manutencao", "Molde"),
        descricao: "  molde de 3 m vazando água  ",
      },
      min(5),
    );
    const saida = await enviar("inj", [iniciar], min(5));
    expect(resultado(saida)).toEqual([{ id: iniciar.id, resultado: "aplicada" }]);
    const p = await um<Record<string, unknown>>(`select * from pausa where id = '${pausaId}'`);
    expect(p).toMatchObject({
      origem: "operador",
      categoria_id: "manutencao",
      motivo_texto: "Molde",
      planejada: false,
      descricao: "molde de 3 m vazando água",
      fim: null,
      aviso_em: null,
    });
    expect(p.inicio).toEqual(min(5));
    expect(await versao("inj")).toBe(antes + 1);
  });

  it("reenviar o mesmo item não duplica; outro pausa.iniciar com o setor pausado é rejeitado", async () => {
    await enviar("inj", [iniciar], min(6));
    const outra = item("inj", "pausa.iniciar", { pausaId: uuid(), origem: "operador", categoriaId: "outro" }, min(6));
    expect(resultado(await enviar("inj", [outra], min(6)))).toEqual([
      { id: outra.id, resultado: "rejeitada", motivo: "ja_pausado" },
    ]);
    expect(await contar("pausa where setor_id = 'inj' and fim is null")).toBe(1);
  });

  it("o estado do tablet traz a pausa aberta e o catálogo do setor (CA8)", async () => {
    const e = await estadoDoSetor("inj", {
      agora: min(7),
      db: leitor,
      config: (s, d) => lerConfigDoSetor(s, d, leitor),
    });
    expect(e.situacao).toBe("pausado");
    expect(e.parada).toEqual({
      tipo: "pausado",
      id: pausaId,
      categoria: "Manutenção",
      motivo: "Molde",
      desde: min(5).toISOString(),
      planejada: false,
    });
    expect(e.config.pausas.map((c) => c.nome)).toEqual([
      "Manutenção",
      "Falta de material",
      "Troca de medida",
      "Refeição",
      "Energia, ar ou água",
      "Pessoas",
      "Outro",
    ]);
    expect(e.config.pausas[0].motivos.map((m) => m.nome)).toContain("Molde");
    expect(e.config.pausas[0].motivos.map((m) => m.nome)).not.toContain("Compressor / ar");
    expect(e.config.pausas[3].motivos.map((m) => m.nome)).toEqual(["Almoço", "Café"]);
    expect(e.config.pausas[6].motivos).toEqual([]);
  });

  it("pausa.encerrar grava fim e encerrada_por = retomar; reenviar não muda nada", async () => {
    const encerrar = item("inj", "pausa.encerrar", { pausaId }, min(17));
    expect(resultado(await enviar("inj", [encerrar], min(17)))).toEqual([{ id: encerrar.id, resultado: "aplicada" }]);
    const p = await um<{ fim: Date; encerrada_por: string }>(`select fim, encerrada_por from pausa where id = '${pausaId}'`);
    expect(p).toEqual({ fim: min(17), encerrada_por: "retomar" });
    const deNovo = item("inj", "pausa.encerrar", { pausaId }, min(18));
    expect(resultado(await enviar("inj", [deNovo], min(18)))).toEqual([{ id: deNovo.id, resultado: "aplicada" }]);
    expect((await um<{ fim: Date }>(`select fim from pausa where id = '${pausaId}'`)).fim).toEqual(min(17));
  });

  it("motivo de outro setor, categoria com lista sem motivo e pausa desconhecida são recusados", async () => {
    const deOutro = item(
      "inj",
      "pausa.iniciar",
      { pausaId: uuid(), origem: "operador", categoriaId: "manutencao", motivoId: await motivoId("manutencao", "Compressor / ar") },
      min(20),
    );
    const semMotivo = item("inj", "pausa.iniciar", { pausaId: uuid(), origem: "operador", categoriaId: "refeicao" }, min(20));
    const fantasma = item("inj", "pausa.encerrar", { pausaId: uuid() }, min(20));
    expect(resultado(await enviar("inj", [deOutro, semMotivo, fantasma], min(20))).map((r) => r.resultado)).toEqual([
      "rejeitada",
      "rejeitada",
      "rejeitada",
    ]);
  });

  it("Outro sem descrição é rejeitado (SCRUM-101)", async () => {
    for (const descricao of [undefined, "   "]) {
      const vazio = item("inj", "pausa.iniciar", { pausaId: uuid(), origem: "operador", categoriaId: "outro", descricao }, min(21));
      expect(resultado(await enviar("inj", [vazio], min(21)))).toEqual([{ id: vazio.id, resultado: "rejeitada", motivo: "dado_invalido" }]);
    }
  });

  it("Outro registra com categoria e descrição", async () => {
    const outro = item("inj", "pausa.iniciar", { pausaId: uuid(), origem: "operador", categoriaId: "outro", descricao: "Faltou luz" }, min(21));
    expect(resultado(await enviar("inj", [outro], min(21)))).toEqual([{ id: outro.id, resultado: "aplicada" }]);
    await enviar("inj", [item("inj", "pausa.encerrar", { pausaId: (outro.dados as { pausaId: string }).pausaId }, min(22))], min(22));
  });
});

describe("aviso respondido, Não parou e contagem (CA4, CA5 do SCRUM-60, CA6)", () => {
  // Teste & Embalagem: limite 15 min.
  it("aviso respondido grava origem aviso_respondido, início retroativo ao último toque e a hora do aviso", async () => {
    await enviar("tes", [toque("tes", T0)], T0);
    const pausaId = uuid();
    const aviso = item(
      "tes",
      "pausa.iniciar",
      {
        pausaId,
        origem: "aviso_respondido",
        categoriaId: "manutencao",
        motivoId: await motivoId("manutencao", "Compressor / ar"),
        avisoEm: min(15).toISOString(),
      },
      min(17),
    );
    expect(resultado(await enviar("tes", [aviso], min(17)))[0]).toMatchObject({ resultado: "aplicada" });
    const p = await um<Record<string, unknown>>(`select * from pausa where id = '${pausaId}'`);
    expect(p).toMatchObject({ origem: "aviso_respondido", motivo_texto: "Compressor / ar" });
    expect(p.inicio).toEqual(T0);
    expect(p.aviso_em).toEqual(min(15));
    expect(p.respondida_em).toEqual(min(17));
  });

  it("um toque com a pausa aberta conta e encerra a pausa por contagem", async () => {
    const t = toque("tes", min(30));
    expect(resultado(await enviar("tes", [t], min(30)))[0]).toMatchObject({ resultado: "aplicada" });
    const p = await um<{ fim: Date; encerrada_por: string }>(
      "select fim, encerrada_por from pausa where setor_id = 'tes' order by inicio desc limit 1",
    );
    expect(p).toEqual({ fim: min(30), encerrada_por: "contagem" });
    expect(await contar("registro_producao where setor_id = 'tes'")).toBe(2);
  });

  it("aviso.dispensar grava a dispensa e adianta a última atividade", async () => {
    const dispensa = item(
      "tes",
      "aviso.dispensar",
      { avisoId: uuid(), avisoEm: min(45).toISOString(), ultimoRegistroEm: min(30).toISOString() },
      min(46),
    );
    expect(resultado(await enviar("tes", [dispensa], min(46)))[0]).toMatchObject({ resultado: "aplicada" });
    const d = await um<Record<string, unknown>>("select * from aviso_dispensado where setor_id = 'tes'");
    expect(d.dispensado_em).toEqual(min(46));
    expect(d.aviso_em).toEqual(min(45));
    const estado = await um<{ ultima_atividade_em: Date }>("select ultima_atividade_em from setor_estado where setor_id = 'tes'");
    expect(estado.ultima_atividade_em).toEqual(min(46));
  });

  it("toque 10 min depois do Não parou (limite 15) não cria lacuna", async () => {
    await enviar("tes", [toque("tes", min(56))], min(56));
    expect(await contar("pausa where setor_id = 'tes' and origem = 'aviso_sem_resposta'")).toBe(0);
  });

  it("registro 20 min depois do anterior, sem pausa no intervalo, cria a pausa Sem motivo (CA6)", async () => {
    await enviar("tes", [toque("tes", min(76))], min(76));
    const p = await um<Record<string, unknown>>("select * from pausa where setor_id = 'tes' and origem = 'aviso_sem_resposta'");
    expect(p).toMatchObject({ categoria_id: null, motivo_id: null, encerrada_por: "contagem", planejada: false });
    expect(p.inicio).toEqual(min(56));
    expect(p.fim).toEqual(min(76));
    expect(p.aviso_em).toEqual(min(71));
  });

  it("os tempos do dia somam a parada sem motivo e a manutenção", async () => {
    const e = await estadoDoSetor("tes", {
      agora: min(80),
      db: leitor,
      config: (s, d) => lerConfigDoSetor(s, d, leitor),
    });
    // Manutenção 0→30 (30 min) + lacuna 56→76 (20 min); dia de 80 min.
    expect(e.tempos).toEqual({ refeicaoMin: 0, paradoMin: 50, ativoMin: 30 });
    expect(e.atividade).toEqual({
      ultimoRegistroEm: min(76).toISOString(),
      ultimaAtividadeEm: min(76).toISOString(),
      minutosLimite: 15,
    });
  });
});
