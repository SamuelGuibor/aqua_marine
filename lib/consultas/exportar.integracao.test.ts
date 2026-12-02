// Exportar (SCRUM-81) contra o banco das migrations, num PGlite em memória, com os dias de exemplo do protótipo.
// Nada cai no Neon. Confere os números do arquivo contra os do Desempenho (CA2 a CA5, CA7, CA8).
import { unzipSync, strFromU8 } from "fflate";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { semearDesempenho } from "../db/semear-desempenho-teste";
import { SECOES, TIPOS_EXPORTAR, type FiltrosExportar } from "../dominio/exportar";
import { AGORA_DESEMPENHO, DIAS_DESEMPENHO, HOJE_DESEMPENHO } from "../exemplos/desempenho-dados";
import type { Leitor } from "./agora";

const { pg, db } = novoBancoDeTeste();
const leitor = db as unknown as Leitor;

vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined }));
vi.mock("../db/cliente", () => ({ dbLeitura: () => leitor }));

const { lerDadosDoRelatorio } = await import("./exportar");
const { lerDesempenho } = await import("./desempenho");
const { historicoDoSetor, lerDadosDoHistorico } = await import("./historico");
const { csvDoRelatorio, montarRelatorio, nomeDoArquivo, resolverPeriodo } = await import("../dominio/exportar");
const { xlsxDosBlocos } = await import("../exportar/xlsx");

const agora = new Date(AGORA_DESEMPENHO);
const trecho = { de: "2026-11-01", ate: "2026-11-09" };
const base: FiltrosExportar = {
  tipo: "mensal",
  periodo: { tipo: "mes" },
  medida: null,
  setores: ["inj", "mon", "tes"],
  secoes: [...SECOES],
  formato: "csv",
};

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora });
  await semearDesempenho(pg, DIAS_DESEMPENHO);
}, 60_000);

afterAll(() => pg.close());

const bloco = (r: ReturnType<typeof montarRelatorio>, id: string) => r.blocos.find((b) => b.id === id);

describe("Relatório mensal", () => {
  it("traz os números do protótipo e os mesmos da tela Desempenho (CA2, CA4)", async () => {
    const dados = await lerDadosDoRelatorio(trecho, { agora });
    const r = montarRelatorio(dados, base, trecho);
    expect(r.semDados).toBe(false);
    expect(bloco(r, "resumo")!.linhas.slice(0, 3)).toEqual([["Placas", 4640], ["Área (m²)", 7313], ["Perdas", 262]]);
    const setores = bloco(r, "setor")!.linhas;
    expect(setores.map((l) => [l[0], l[1], l[3]])).toEqual([["Injetora", 1504, 27], ["Montagem", 1696, 30], ["Teste & Embalagem", 1440, 25]]);
    // O card cita 2.269,5 m² na Injetora; os dados de exemplo do banco dão outra divisão, com o mesmo total de 7.313 m².
    expect(setores.reduce((t, l) => t + Number(l[2]), 0)).toBe(7313);
    expect(bloco(r, "operadoras")!.linhas.find((l) => l[0] === "Maiara")?.[1]).toBe(766);

    const tela = await lerDesempenho("mes", HOJE_DESEMPENHO, {
      db: leitor,
      lerFechados: (s, de, ate) => lerDadosDoHistorico(s, de, ate, leitor),
    });
    expect(bloco(r, "resumo")!.linhas[0][1]).toBe(tela.numeros.placas);
    expect(bloco(r, "resumo")!.linhas[2][1]).toBe(tela.numeros.perdas);
    expect(dados.desempenho.numeros).toEqual(tela.numeros);
  });

  it("CSV com ponto e vírgula, BOM e vírgula decimal (CA3)", async () => {
    const r = montarRelatorio(await lerDadosDoRelatorio(trecho, { agora }), base, trecho);
    const csv = csvDoRelatorio(r);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("Injetora;1504;2598,5;27");
    expect(csv).toContain("Área (m²);7313");
  });

  it("desmarcar Montagem tira a linha e o bloco de operadoras; desmarcar seção tira o bloco (CA5)", async () => {
    const dados = await lerDadosDoRelatorio(trecho, { agora });
    const r = montarRelatorio(dados, { ...base, setores: ["inj", "tes"], secoes: ["resumo", "setor", "operadoras"] }, trecho);
    expect(bloco(r, "setor")!.linhas.map((l) => l[0])).toEqual(["Injetora", "Teste & Embalagem"]);
    expect(bloco(r, "operadoras")).toBeUndefined();
    expect(bloco(r, "medida")).toBeUndefined();
  });

  it("período sem produção é 'sem dados' (CA7)", async () => {
    const antes = { de: "2026-10-01", ate: "2026-10-31" };
    const r = montarRelatorio(await lerDadosDoRelatorio(antes, { agora }), { ...base, periodo: { tipo: "anterior" } }, antes);
    expect(r.semDados).toBe(true);
  });

  it("o Excel abre como pasta com uma aba por bloco (CA2)", async () => {
    const r = montarRelatorio(await lerDadosDoRelatorio(trecho, { agora }), base, trecho);
    const arquivos = unzipSync(xlsxDosBlocos(r.blocos));
    expect(Object.keys(arquivos)).toContain("xl/workbook.xml");
    expect(Object.keys(arquivos).filter((n) => n.startsWith("xl/worksheets/"))).toHaveLength(r.blocos.length);
    expect(strFromU8(arquivos["xl/worksheets/sheet1.xml"])).toContain("<v>4640</v>");
  });
});

describe("os cinco tipos geram CSV e Excel sem erro (CA8)", () => {
  it.each(TIPOS_EXPORTAR)("%s", async (tipo) => {
    const dados = await lerDadosDoRelatorio(trecho, { agora });
    const r = montarRelatorio(dados, { ...base, tipo }, trecho);
    expect(csvDoRelatorio(r).length).toBeGreaterThan(0);
    expect(xlsxDosBlocos(r.blocos).length).toBeGreaterThan(0);
  });

  it("operadoras traz a Maiara por dia e medida", async () => {
    const dados = await lerDadosDoRelatorio(trecho, { agora });
    const r = montarRelatorio(dados, { ...base, tipo: "operadoras" }, trecho);
    expect(r.blocos[0].linhas.some((l) => l[1] === "Maiara")).toBe(true);
  });
});

describe("período e nome do arquivo", () => {
  it("mês vai até ontem; 7 dias não contam hoje; dia 1 não tem trecho", () => {
    expect(resolverPeriodo({ tipo: "mes" }, "2026-11-10")).toEqual({ de: "2026-11-01", ate: "2026-11-09" });
    expect(resolverPeriodo({ tipo: "7d" }, "2026-11-10")).toEqual({ de: "2026-11-03", ate: "2026-11-09" });
    expect(resolverPeriodo({ tipo: "mes" }, "2026-11-01")).toBeNull();
    expect(resolverPeriodo({ tipo: "anterior" }, "2026-11-10")).toEqual({ de: "2026-10-01", ate: "2026-10-31" });
    expect(resolverPeriodo({ tipo: "datas", de: "2026-11-05", ate: "2026-11-02" }, "2026-11-10")).toBeNull();
  });

  it("nome: aquapulse_<tipo>_<periodo>_<todas|Nm>.<ext>", () => {
    expect(nomeDoArquivo({ tipo: "mensal", medida: null, formato: "xlsx" }, { de: "2026-10-01", ate: "2026-10-31" })).toBe("aquapulse_mensal_2026-10_todas.xlsx");
    expect(nomeDoArquivo({ tipo: "perdas", medida: 3, formato: "csv" }, { de: "2026-11-03", ate: "2026-11-09" })).toBe("aquapulse_perdas_2026-11-03_2026-11-09_3m.csv");
  });
});

// Garante que o histórico direto e o da exportação concordam no recorte (a base dos números).
describe("histórico", () => {
  it("o trecho lido bate com o histórico do setor", async () => {
    const h = await historicoDoSetor("mon", trecho.de, trecho.ate, null, { agora, db: leitor, lerFechados: (s, de, ate) => lerDadosDoHistorico(s, de, ate, leitor) });
    const dados = await lerDadosDoRelatorio(trecho, { agora });
    expect(dados.historicos.mon.dias.length).toBe(h.dias.length);
  });
});
