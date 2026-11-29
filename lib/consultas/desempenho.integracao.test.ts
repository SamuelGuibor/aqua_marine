// Desempenho do RH (SCRUM-69) contra o banco das migrations, num PGlite em memória. Os dias de exemplo do protótipo
// (lib/exemplos/desempenho-dados.ts) viram registros de verdade; nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { tagDoMes } from "../cache/tags";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { semearDesempenho } from "../db/semear-desempenho-teste";
import { SETORES } from "../dominio/desempenho";
import type { SetorId } from "../dominio/tablets";
import { resumoPausas } from "../dominio/pausas-resumo";
import { AGORA_DESEMPENHO, DIAS_DESEMPENHO, HOJE_DESEMPENHO } from "../exemplos/desempenho-dados";
import type { Leitor } from "./agora";

const { pg, db } = novoBancoDeTeste();
const leitor = db as unknown as Leitor;

const cache = vi.hoisted(() => ({ tags: [] as string[][], vidas: [] as unknown[] }));
vi.mock("next/cache", () => ({
  cacheLife: (v: unknown) => cache.vidas.push(v),
  cacheTag: (...t: string[]) => cache.tags.push(t),
}));
vi.mock("../db/cliente", () => ({ dbLeitura: () => leitor }));

const { desempenho, lerDesempenho, lerRegistroDoDia, registroDoDia, tagsDoDesempenho } = await import("./desempenho");
const { historicoDoSetor, lerDadosDoHistorico } = await import("./historico");
const { lerPausasDosDias } = await import("./pausas-rh");

const semCache = { db: leitor, lerFechados: (s: SetorId, de: string, ate: string) => lerDadosDoHistorico(s, de, ate, leitor) };

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: new Date(AGORA_DESEMPENHO) });
  await semearDesempenho(pg, DIAS_DESEMPENHO);
  // Um registro de hoje (10/11), que não pode entrar em nenhum total.
  const { id: j } = (await pg.query<{ id: string }>(
    "insert into jornada (setor_id, dia, aberta_em, origem) values ('mon', '2026-11-10', '2026-11-10T10:00:00Z', 'tablet') returning id::text as id",
  )).rows[0];
  const { id: u } = (await pg.query<{ id: string }>("select id::text as id from usuario limit 1")).rows[0];
  await pg.exec(`insert into registro_producao (id, setor_id, dia, jornada_id, tipo, natureza, quantidade, placas, medida_id, origem, usuario_id, ocorrido_em)
    values ('10000000-0000-4000-8000-000000000001', 'mon', '2026-11-10', '${j}', 'mon_placa', 'toque', 99, 99, 2, 'rh', '${u}', '2026-11-10T11:00:00Z')`);
}, 60_000);

afterAll(() => pg.close());

describe("desempenho no banco", () => {
  it("números, metas e série do mês com os dados do protótipo (CA1 a CA3)", async () => {
    const d = await lerDesempenho("mes", HOJE_DESEMPENHO, semCache);
    expect(d.numeros).toMatchObject({ placas: 4640, areaM2: 7313, perdas: 262, perdasPct: 5.34, produtivoMin: 8271, paradoMin: 281, produtivoPct: 96.7 });
    expect(d.metas.setores.map((m) => [m.feito, m.metaMes, m.pct, m.fazDia, m.precisaDia, m.fechaEm])).toEqual([
      [1504, 5670, 27, 301, 278, 6016],
      [1696, 5670, 30, 339, 265, 6784],
      [1440, 5670, 25, 288, 282, 5760],
    ]);
    expect(d.metas).toMatchObject({ diasUteis: 21, restantes: 15 });
    expect(d.serie.dias.map((x) => x.valor)).toEqual([801, 695, 565, 415, 660]);
    expect(Math.round(d.serie.media!)).toBe(627);
    expect(d.serie).toMatchObject({ meta: 540, naMeta: 4 });
    expect(d.serie.dias.at(-1)!.variacao).toBe(59);
    expect(d.eficiencia).toMatchObject({ placasPorPacote: 9.9, aprovacao: 86.6, ciclos: 2762, placasPorHora: 34 });
    expect(d.eficiencia.pacotes).toEqual([{ placasPorPacote: 10, pacotes: 136 }, { placasPorPacote: 8, pacotes: 10 }]);
    expect(d.eficiencia.paradas.map((p) => [p.id, p.minutos])).toEqual([
      ["manutencao", 106],
      ["falta_material", 65],
      ["troca_medida", 48],
      ["outros", 62],
    ]);
    expect(d.composicao.operadoras.map((o) => [o.nome, o.montadas, o.pct])).toEqual([
      ["Maiara", 766, 45],
      ["Helena", 413, 24],
      ["Maria", 364, 21],
      ["Daniel", 153, 9],
    ]);
    expect(d.celulas["mon:2026-11-05"].origem).toBe("rh");
  });

  it("a célula da matriz é o valor do historicoDoSetor do mesmo dia e setor (CA4)", async () => {
    const d = await lerDesempenho("7d", HOJE_DESEMPENHO, semCache);
    for (const s of SETORES) {
      const h = await historicoDoSetor(s, d.de, d.ate, null, { agora: new Date(AGORA_DESEMPENHO), ...semCache });
      for (const dia of d.dias) {
        const doHistorico = h.dias.find((x) => x.dia === dia);
        expect(d.celulas[`${s}:${dia}`]?.valor ?? null).toBe(doHistorico?.valorDoDia ?? null);
      }
    }
    expect(Object.keys(d.celulas)).toHaveLength(15);
  });

  it("registroDoDia da Injetora e do Teste em 09/11 (CA5)", async () => {
    const inj = await lerRegistroDoDia("inj", "2026-11-09", HOJE_DESEMPENHO, leitor);
    expect(inj.injetora).toMatchObject({ boas: 276, perdidas: 6, ciclos: 564, areaM2: 400, eficiencia: 97.9, placasPorHora: 26, ciclosPorHora: 53 });
    expect(inj.injetora!.porMedida.map((p) => [p.medida, p.boas])).toEqual([[2, 28], [3, 248]]);
    expect(inj.injetora!.porTipo.map((p) => [p.rotulo, p.quantidade])).toEqual([["Caninho total", 4], ["Cabeçote meio", 2]]);
    expect(inj).toMatchObject({ origens: ["Tablet Injetora"], semDados: false });
    const tes = await lerRegistroDoDia("tes", "2026-11-09", HOJE_DESEMPENHO, leitor);
    expect(tes.teste).toMatchObject({ testadas: 343, embaladas: 270, defeitos: 73, perdaPct: 21.3, pacotes: 27, placasPorPacote: 10 });
    const mon = await lerRegistroDoDia("mon", "2026-11-05", HOJE_DESEMPENHO, leitor);
    expect(mon.correcoes).toHaveLength(1);
    expect(mon.correcoes[0]).toMatchObject({ tipo: "correcao", motivo: "Toques esquecidos no fim do dia" });
    expect(mon.origens).toContain("Lançado pela Administração");
    expect(mon.totais.mon.find((o) => o.nome === "Daniel")).toMatchObject({ placas: 83 });
  });

  it("hoje não entra; repetir não vai ao banco; a tag mes: invalidada traz o número novo (CA7)", async () => {
    // A consulta de verdade, com as funções de cache espionadas: tags por mês e setor, vida de horas.
    cache.tags.length = 0;
    cache.vidas.length = 0;
    const d = await desempenho("mes", { agora: new Date(AGORA_DESEMPENHO) });
    expect(d.numeros.placas).toBe(4640);
    expect(cache.vidas).toContain("hours");
    expect(cache.tags[0]).toEqual(tagsDoDesempenho(HOJE_DESEMPENHO));
    expect(tagsDoDesempenho(HOJE_DESEMPENHO)).toEqual(
      expect.arrayContaining([tagDoMes("inj", "2026-11-01"), tagDoMes("mon", "2026-11-01"), tagDoMes("tes", "2026-11-01"), "config:metas"]),
    );

    // Um cache por tag como o do Next.
    let leituras = 0;
    const entradas = new Map<string, { tags: string[]; valor: Awaited<ReturnType<typeof lerDesempenho>> }>();
    const ler = async () => {
      const chave = `mes:${HOJE_DESEMPENHO}`;
      const achada = entradas.get(chave);
      if (achada) return achada.valor;
      leituras++;
      const valor = await lerDesempenho("mes", HOJE_DESEMPENHO, semCache);
      entradas.set(chave, { tags: tagsDoDesempenho(HOJE_DESEMPENHO), valor });
      return valor;
    };
    const invalidar = (tag: string) => {
      for (const [k, e] of entradas) if (e.tags.includes(tag)) entradas.delete(k);
    };
    const antes = await ler();
    await ler();
    expect(leituras).toBe(1);

    // Correção num dia do mês (como a action grava: linha rh com correcao_id) e a tag do mês invalidada.
    const { id: jornadaId } = (await pg.query<{ id: string }>("select id::text as id from jornada where setor_id = 'inj' and dia = '2026-11-04'")).rows[0];
    const { id: u } = (await pg.query<{ id: string }>("select id::text as id from usuario limit 1")).rows[0];
    const { id: c } = (await pg.query<{ id: string }>(
      `insert into correcao_registro (tipo, setor_id, dia, jornada_id, usuario_id, motivo) values ('correcao', 'inj', '2026-11-04', '${jornadaId}', '${u}', 'teste') returning id::text as id`,
    )).rows[0];
    await pg.exec(`insert into registro_producao (id, setor_id, dia, jornada_id, tipo, natureza, quantidade, placas, ciclos, medida_id, origem, usuario_id, correcao_id, ocorrido_em)
      values ('10000000-0000-4000-8000-000000000002', 'inj', '2026-11-04', '${jornadaId}', 'inj_boa2', 'correcao', 10, 10, 20, 2, 'rh', '${u}', '${c}', now())`);
    invalidar(tagDoMes("inj", "2026-11-04"));
    const depois = await ler();
    expect(leituras).toBe(2);
    expect(depois.numeros.placas).toBe(antes.numeros.placas + 10);
    expect(depois.celulas["inj:2026-11-04"].origem).toBe("rh");
    // O registro de hoje (99 placas na Montagem) não entrou em nada.
    expect(depois.celulas["mon:2026-11-10"]).toBeUndefined();
    expect(depois.metas.setores[1].feito).toBe(1696);
  });

  it("registroDoDia em cache pela tag do dia", async () => {
    cache.tags.length = 0;
    const r = await registroDoDia("tes", "2026-11-09", { agora: new Date(AGORA_DESEMPENHO) });
    expect(r.valor).toBe(270);
    expect(cache.tags[0]).toEqual(["dia:tes:2026-11-09", "mes:tes:2026-11", "config:metas", "config:medidas"]);
  });

  it("mês sem produção devolve vazio (CA8)", async () => {
    const d = await lerDesempenho("mes", "2026-10-15", semCache);
    expect(d.semDados).toBe(true);
    expect(d.numeros.perdasPct).toBeNull();
  });

  it("tempo parado igual ao de RH · Pausas no mesmo recorte, com uma pausa que ficou aberta num dia passado (77 CA6)", async () => {
    const antes = await lerDesempenho("mes", HOJE_DESEMPENHO, semCache);
    // Pausa não planejada de 09/11 que ninguém encerrou (o fechamento do dia não encerra pausa): 20:00 até 24:00.
    const { id: j } = (await pg.query<{ id: string }>("select id::text as id from jornada where setor_id = 'inj' and dia = '2026-11-09'")).rows[0];
    await pg.exec(`insert into pausa (id, setor_id, dia, jornada_id, inicio, origem, categoria_id, planejada)
      values ('30000000-0000-4000-8000-000000000001', 'inj', '2026-11-09', '${j}', '2026-11-09T23:00:00Z', 'operador', 'manutencao', false)`);
    const d = await lerDesempenho("mes", HOJE_DESEMPENHO, semCache);
    expect(d.numeros.paradoMin).toBe(antes.numeros.paradoMin + 240);

    // RH · Pausas: a mesma leitura e a mesma conta (`resumoPausas`), no mesmo trecho, com o relógio de agora.
    const { pausas } = await lerPausasDosDias(d.de, d.ate, leitor);
    expect(pausas.some((p) => p.fim === null)).toBe(true);
    const rh = resumoPausas(pausas, { agora: new Date(AGORA_DESEMPENHO) });
    expect(d.numeros.paradoMin).toBe(rh.tempoParadoMin);
    expect(d.eficiencia.paradoMin).toBe(rh.tempoParadoMin);
    expect(d.eficiencia.paradas.reduce((t, p) => t + p.minutos, 0)).toBe(rh.tempoParadoMin);
    // Mais tarde, o mesmo número (o dia passado não depende do relógio).
    const depois = resumoPausas(pausas, { agora: new Date("2026-11-20T12:00:00Z") });
    expect(depois.tempoParadoMin).toBe(rh.tempoParadoMin);
  });
});
