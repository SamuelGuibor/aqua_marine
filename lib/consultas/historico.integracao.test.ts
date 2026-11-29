// historicoDoSetor contra o banco das migrations, num PGlite em memória (SCRUM-62 CA1 a CA5 e CA8).
// Os dias de exemplo do protótipo (lib/exemplos/historico-dados.ts) viram registros de verdade; nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { tagDoDia } from "../cache/tags";
import {
  AGORA_INJ_TES,
  AGORA_MON,
  contaDoExemplo,
  type DiaExemplo,
  DIAS_INJETORA,
  DIAS_MONTAGEM,
  DIAS_TESTE,
  idDaMedida,
  instanteLocal,
} from "../exemplos/historico-dados";
import { PERIODOS } from "../dominio/historico";
import type { SetorId } from "../dominio/tablets";
import { type Leitor, lerDadosDoAgora, montarResumoSetor } from "./agora";

const { pg, db } = novoBancoDeTeste();
const leitor = db as unknown as Leitor;

// A função em cache usa `dbLeitura()` e as funções de cache do Next: aqui, o PGlite e espiões.
const cache = vi.hoisted(() => ({ tags: [] as string[][], vidas: [] as unknown[] }));
vi.mock("next/cache", () => ({
  cacheLife: (v: unknown) => cache.vidas.push(v),
  cacheTag: (...t: string[]) => cache.tags.push(t),
}));
vi.mock("../db/cliente", () => ({ dbLeitura: () => leitor }));

const { dadosFechadosEmCache, historicoDoPeriodo, historicoDoSetor, lerDadosDoHistorico, tagsDoTrecho } = await import(
  "./historico"
);

const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const texto = (v: string | number | null | undefined) => (v === null || v === undefined ? "null" : `'${v}'`);

let admin: string;
let botao: string;
const tablets = new Map<string, string>();
const operadoras = new Map<string, string>();
const mesas = new Map<number, string>();
let codigo = 100;

async function idDoTablet(setor: SetorId, nome: string) {
  const chave = `${setor}:${nome}`;
  if (!tablets.has(chave)) {
    const { id } = await um<{ id: string }>(`
      insert into tablet (nome, setor_id, codigo, codigo_seq, criado_por)
      values ('${nome}', '${setor}', 'TAB-TEST-${++codigo}', ${codigo}, '${admin}') returning id`);
    tablets.set(chave, id);
  }
  return tablets.get(chave)!;
}

async function idDaOperadora(nome: string) {
  if (!operadoras.has(nome)) {
    const { id } = await um<{ id: string }>(`insert into operadora (nome) values ('${nome}') returning id`);
    operadoras.set(nome, id);
  }
  return operadoras.get(nome)!;
}

/** Grava um registro (para o registro atrasado do CA8). */
async function gravarRegistro(
  setor: SetorId,
  dia: string,
  jornadaId: string,
  loteId: string | null,
  r: DiaExemplo["registros"][number],
  em: string,
  tabletId: string | null,
) {
  const { placas, ciclos } = contaDoExemplo(r);
  const origem = r.origem ?? "tablet";
  await pg.exec(`
    insert into registro_producao
      (id, setor_id, dia, jornada_id, lote_id, tipo, natureza, quantidade, placas, ciclos, medida_id,
       mesa_id, operadora_id, origem, tablet_id, botao_id, usuario_id, ocorrido_em)
    values ('${uuid()}', '${setor}', '${dia}', '${jornadaId}', ${texto(loteId)}, '${r.tipo}', 'toque',
      ${r.quantidade}, ${placas}, ${ciclos}, ${idDaMedida(r.medida)},
      ${texto(r.mesa ? mesas.get(r.mesa) : null)}, ${texto(r.operadora ? await idDaOperadora(r.operadora) : null)},
      '${origem}', ${texto(origem === "tablet" ? tabletId : null)}, ${texto(origem === "esp32" ? botao : null)},
      ${texto(origem === "rh" ? admin : null)}, '${em}')`);
}

const jornadas = new Map<string, string>();

/** Grava a jornada, os lotes, os registros e as pausas de cada dia de exemplo. */
async function gravarDias(setor: SetorId, dias: readonly DiaExemplo[]) {
  for (const d of dias) {
    const tabletId = d.tablet ? await idDoTablet(setor, d.tablet) : null;
    const fechadaEm = d.fim ? instanteLocal(d.dia, d.fim) : null;
    const { id: jornadaId } = await um<{ id: string }>(`
      insert into jornada (setor_id, dia, aberta_em, fechada_em, fechamento, fechada_por_tablet_id, fechada_com_zero,
        origem, sem_horario, operadoras_informadas)
      values ('${setor}', '${d.dia}', ${texto(d.inicio ? instanteLocal(d.dia, d.inicio) : null)}, ${texto(fechadaEm)},
        ${fechadaEm ? (d.origem === "rh" ? "'rh'" : "'manual'") : "null"}, ${texto(d.fechadaComZero ? tabletId : null)},
        ${d.fechadaComZero ? "true" : "false"}, '${d.origem}', ${d.semHorario ? "true" : "false"},
        ${texto(d.operadorasInformadas)}) returning id`);
    jornadas.set(`${setor}:${d.dia}`, jornadaId);
    const lotes = new Map<number, string>();
    let sequencia = 0;
    for (const r of d.registros) {
      const em = instanteLocal(d.dia, r.em ?? d.inicio ?? "12:00");
      let loteId: string | null = null;
      if (setor !== "mon" && (r.origem ?? "tablet") === "tablet") {
        if (!lotes.has(r.medida)) {
          const id = uuid();
          await pg.exec(`
            insert into lote (id, setor_id, jornada_id, dia, medida_id, sequencia, aberto_em, fechado_em, motivo_fechamento)
            values ('${id}', '${setor}', '${jornadaId}', '${d.dia}', ${idDaMedida(r.medida)}, ${++sequencia},
              '${em}', '${em}', 'troca_medida')`);
          lotes.set(r.medida, id);
        }
        loteId = lotes.get(r.medida)!;
      }
      await gravarRegistro(setor, d.dia, jornadaId, loteId, r, em, tabletId);
    }
    for (const p of d.pausas ?? []) {
      await pg.exec(`
        insert into pausa (id, setor_id, dia, jornada_id, inicio, fim, origem, planejada, encerrada_por)
        values ('${uuid()}', '${setor}', '${d.dia}', '${jornadaId}', '${instanteLocal(d.dia, p.inicio)}',
          '${instanteLocal(d.dia, p.fim)}', 'operador', ${p.planejada}, 'retomar')`);
    }
  }
}

// O pacote de 8 + 10 (CA3) num dia à parte.
const DIA_PACOTE_8 = "2026-11-20";

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: new Date(AGORA_MON) });
  ({ id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'"));
  for (const r of (await pg.query<{ id: string; numero: number }>("select id::text as id, numero from mesa")).rows) {
    mesas.set(r.numero, r.id);
  }
  ({ id: botao } = await um<{ id: string }>(
    `insert into botao_esp32 (nome, criado_por) values ('Botão mesa 1', '${admin}') returning id`,
  ));
  await gravarDias("inj", DIAS_INJETORA);
  await gravarDias("tes", DIAS_TESTE);
  await gravarDias("mon", DIAS_MONTAGEM);
  await gravarDias("tes", [
    {
      dia: DIA_PACOTE_8,
      inicio: "07:00",
      fim: "16:00",
      origem: "tablet",
      tablet: "Tablet Teste",
      registros: [
        { tipo: "tes_pacote", quantidade: 1, placas: 8, medida: 3, em: "08:00" },
        { tipo: "tes_pacote", quantidade: 1, placas: 10, medida: 3, em: "09:00" },
      ],
    },
  ]);
}, 60_000);

afterAll(() => pg.close());

const semCache = { lerFechados: (s: SetorId, de: string, ate: string) => lerDadosDoHistorico(s, de, ate, leitor) };
const opcoes = (agora: string) => ({ agora: new Date(agora), db: leitor, ...semCache });

describe("historicoDoSetor no banco", () => {
  it("Injetora 09/11 com os números do protótipo (CA2)", async () => {
    const h = await historicoDoPeriodo("inj", "7d", null, opcoes(AGORA_INJ_TES));
    const dia = h.dias.find((d) => d.dia === "2026-11-09")!;
    expect(dia.injetora!.doDia).toMatchObject({ boas: 276, perdidas: 6, ciclos: 564, areaM2: 400, eficiencia: 97.9 });
    expect(dia.injetora!.porMedida.map((p) => [p.medida, p.boas, p.ciclos, p.areaM2])).toEqual([
      [2, 28, 62, 28],
      [3, 248, 502, 372],
    ]);
    expect(dia).toMatchObject({ inicio: "2026-11-09T10:09:59.000Z", termino: "2026-11-09T20:51:00.000Z", produtivoMin: 634, paradoMin: 7 });
    expect(dia.origens).toEqual(["Tablet Injetora"]);
    expect(h.resumo.injetora).toMatchObject({ boas: 1346, perdidas: 40, ciclos: 2762, eficiencia: 97.1 });
    expect(h.resumo).toMatchObject({ dias: 5, areaM2: 2032.5, produtivoMin: 3096, paradoMin: 60 });
  });

  it("o valor que conta para a meta é o mesmo do resumo do dia (CA1)", async () => {
    for (const [setor, dias, agora] of [
      ["inj", DIAS_INJETORA, AGORA_INJ_TES],
      ["tes", DIAS_TESTE, AGORA_INJ_TES],
      ["mon", DIAS_MONTAGEM, AGORA_MON],
    ] as const) {
      const h = await historicoDoPeriodo(setor, "7d", null, opcoes(agora));
      expect(h.dias.length).toBe(dias.length);
      for (const d of h.dias) {
        const doAgora = await lerDadosDoAgora(d.dia, {}, leitor);
        const resumo = montarResumoSetor(setor, doAgora, new Date(instanteLocal(d.dia, "23:59")));
        expect(d.valorDoDia).toBe(resumo.valor);
      }
    }
  });

  it("pacote de 8 e de 10 placas somam 18 embaladas e 27 m² (CA3)", async () => {
    const h = await historicoDoSetor("tes", DIA_PACOTE_8, DIA_PACOTE_8, null, opcoes(instanteLocal(DIA_PACOTE_8, "23:00")));
    expect(h.dias[0].teste!.doDia).toMatchObject({ embaladas: 18, pacotes: 2, areaM2: 27 });
  });

  it("só dias com registro; hoje em andamento em todos os períodos (CA4)", async () => {
    const h7 = await historicoDoPeriodo("inj", "7d", null, opcoes(AGORA_INJ_TES));
    // 07 e 08/11 (fim de semana) não viram linha zerada.
    expect(h7.dias.map((d) => d.dia)).toEqual(["2026-11-09", "2026-11-06", "2026-11-05", "2026-11-04", "2026-11-03"]);
    for (const periodo of PERIODOS) {
      const h = await historicoDoPeriodo("mon", periodo, null, opcoes(AGORA_MON));
      expect(h.dias[0]).toMatchObject({ dia: "2026-11-10", ehHoje: true, emAndamento: true, termino: null });
    }
    const mon = await historicoDoPeriodo("mon", "7d", null, opcoes(AGORA_MON));
    expect(mon.dias.map((d) => [d.dia, d.valor, d.paraRevisar])).toEqual([
      ["2026-11-10", 127, false],
      ["2026-11-06", 0, true],
      ["2026-11-05", 342, false],
    ]);
    expect(mon.dias[0].origens).toEqual(["Tablet + botão ESP32"]);
    expect(mon.dias[1].origens).toEqual(["Tablet Montagem"]);
    expect(mon.dias[2].origens).toEqual(["Lançado pelo RH"]);
    expect(mon.dias[0].montagem!.porOperadora[0]).toMatchObject({ nome: "Helena", total: 52 });
    expect(mon.resumo.montagem).toEqual({ ritmo: 54, destaque: { nome: "Helena", placas: 52, dia: "2026-11-10" }, paraRevisar: 1 });
  });

  it("medida=3: só dias com 3 m, produção só de 3 m, tempos do resumo nulos (CA5)", async () => {
    const h = await historicoDoPeriodo("tes", "7d", 3, opcoes(AGORA_INJ_TES));
    expect(h.dias).toHaveLength(5);
    expect(h.dias[0].teste!.filtrado).toMatchObject({ embaladas: 150, pacotes: 15, areaM2: 225 });
    expect(h.dias[0].produtivoMin).toBe(457);
    expect(h.resumo).toMatchObject({ produtivoMin: null, paradoMin: null });
    const so2 = await historicoDoPeriodo("tes", "7d", 2, opcoes(AGORA_INJ_TES));
    expect(so2.dias.map((d) => d.dia)).toEqual(["2026-11-09", "2026-11-06"]);
  });
});

describe("cache dos dias fechados (CA8)", () => {
  it("a entrada leva a tag de cada dia e dura dias", async () => {
    cache.tags.length = 0;
    cache.vidas.length = 0;
    const linhas = await dadosFechadosEmCache("inj", "2026-11-03", "2026-11-09");
    expect(linhas.producao.length).toBeGreaterThan(0);
    expect(cache.vidas).toEqual(["days"]);
    expect(cache.tags[0]).toEqual(expect.arrayContaining([tagDoDia("inj", "2026-11-03"), tagDoDia("inj", "2026-11-09")]));
    expect(cache.tags[0].filter((t) => t.startsWith("dia:"))).toHaveLength(7);
  });

  it("repetir sem mudança não vai ao banco; registro atrasado invalida o dia e a próxima leitura traz o número novo", async () => {
    // Um cache por tag como o do Next: a entrada some quando uma tag dela é invalidada.
    let leiturasDoBanco = 0;
    const entradas = new Map<string, { tags: string[]; valor: Awaited<ReturnType<typeof lerDadosDoHistorico>> }>();
    const lerFechados = async (s: SetorId, de: string, ate: string) => {
      const chave = `${s}:${de}:${ate}`;
      const achada = entradas.get(chave);
      if (achada) return achada.valor;
      leiturasDoBanco++;
      const valor = await lerDadosDoHistorico(s, de, ate, leitor);
      entradas.set(chave, { tags: tagsDoTrecho(s, de, ate), valor });
      return valor;
    };
    const invalidar = (tag: string) => {
      for (const [chave, e] of entradas) if (e.tags.includes(tag)) entradas.delete(chave);
    };
    // Hoje = 10/11: 04 a 09/11 vêm do cache; hoje (sem registro) é lido ao vivo.
    const ler = () =>
      historicoDoSetor("inj", "2026-11-04", "2026-11-10", null, { agora: new Date(AGORA_MON), db: leitor, lerFechados });

    const primeira = await ler();
    expect(leiturasDoBanco).toBe(1);
    await ler();
    expect(leiturasDoBanco).toBe(1);

    // Registro atrasado no dia 06/11, como o sync grava (e a tag que ele devolve, ver aplicar-operacao).
    await gravarRegistro("inj", "2026-11-06", jornadas.get("inj:2026-11-06")!, null,
      { tipo: "inj_boa2", quantidade: 5, medida: 3, origem: "rh" }, instanteLocal("2026-11-06", "15:00"), null);
    invalidar(tagDoDia("inj", "2026-11-06"));

    const depois = await ler();
    expect(leiturasDoBanco).toBe(2);
    const valor = (h: typeof primeira) => h.dias.find((d) => d.dia === "2026-11-06")!.valor;
    expect(valor(depois)).toBe(valor(primeira) + 5);
  });
});
