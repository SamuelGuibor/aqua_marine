// Regras puras do histórico (SCRUM-62): períodos, medida, arquivo e a montagem dos dias e do resumo, com os dias de
// exemplo do protótipo (lib/exemplos/historico-dados.ts). O mesmo cálculo contra o banco está no teste de integração.
import { describe, expect, it } from "vitest";

import {
  AGORA_INJ_HOJE,
  AGORA_INJ_TES,
  AGORA_MON,
  dadosDoExemplo,
  DIAS_INJETORA,
  DIAS_MONTAGEM,
  DIAS_TESTE,
  HOJE_INJETORA,
  janelaDe,
} from "../exemplos/historico-dados";
import {
  diasEntre,
  etiquetasDeOrigem,
  lerMedida,
  lerPeriodo,
  montarHistorico,
  nomeDoArquivo,
  resolverPeriodo,
  setorDoNomeNoArquivo,
  tituloDoPeriodo,
} from "./historico";

describe("período, medida e arquivo", () => {
  it("resolve os períodos terminando hoje (decisão: incluem hoje)", () => {
    expect(resolverPeriodo("hoje", "2026-11-10")).toEqual({ de: "2026-11-10", ate: "2026-11-10" });
    expect(resolverPeriodo("7d", "2026-11-10")).toEqual({ de: "2026-11-04", ate: "2026-11-10" });
    expect(resolverPeriodo("30d", "2026-11-10")).toEqual({ de: "2026-10-12", ate: "2026-11-10" });
    expect(resolverPeriodo("mes", "2026-11-10")).toEqual({ de: "2026-11-01", ate: "2026-11-10" });
    expect(resolverPeriodo("7d", "2026-03-02")).toEqual({ de: "2026-02-24", ate: "2026-03-02" });
    expect(diasEntre("2026-10-30", "2026-11-02")).toEqual(["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02"]);
  });

  it("lê período e medida da URL e monta o nome do arquivo", () => {
    expect(lerPeriodo("30d")).toBe("30d");
    expect(lerPeriodo("x")).toBe("7d");
    expect(lerPeriodo(null)).toBe("7d");
    expect(lerMedida("3m")).toBe(3);
    expect(lerMedida("3")).toBe(3);
    expect(lerMedida("todas")).toBeNull();
    expect(lerMedida("abc")).toBeNull();
    expect(nomeDoArquivo("inj", "7d", null)).toBe("historico-injetora_7d_todas.csv");
    expect(nomeDoArquivo("tes", "30d", 3)).toBe("historico-teste_30d_3m.csv");
    expect(nomeDoArquivo("mon", "mes", 2)).toBe("historico-montagem_mes_2m.csv");
    expect(setorDoNomeNoArquivo("teste")).toBe("tes");
    expect(setorDoNomeNoArquivo("tes")).toBeNull();
    expect(tituloDoPeriodo("mes", "2026-11-10")).toBe("Este mês");
    expect(tituloDoPeriodo("mes", "2026-11-10", true)).toBe("Novembro");
  });

  it("uma etiqueta por origem; com botão ESP32 os tablets viram uma só", () => {
    expect(etiquetasDeOrigem([{ origem: "tablet", tabletNome: "Tablet Injetora" }])).toEqual(["Tablet Injetora"]);
    expect(
      etiquetasDeOrigem([
        { origem: "tablet", tabletNome: "Tablet Injetora 2" },
        { origem: "tablet", tabletNome: "Tablet Injetora" },
        { origem: "rh", tabletNome: null },
      ]),
    ).toEqual(["Tablet Injetora", "Tablet Injetora 2", "Lançado pelo RH"]);
    expect(
      etiquetasDeOrigem([
        { origem: "tablet", tabletNome: "Tablet Montagem" },
        { origem: "esp32", tabletNome: null },
      ]),
    ).toEqual(["Tablet + botão ESP32"]);
  });
});

const injetora = (medida: number | null = null, agora = AGORA_INJ_TES, hoje = "2026-11-09", dias = DIAS_INJETORA) =>
  montarHistorico(dadosDoExemplo("inj", dias, janelaDe(-6, hoje, agora)), medida);

describe("Injetora com os dados do protótipo", () => {
  it("09/11: 276 boas, 6 perdidas, 564 ciclos, 400 m², 97,9% e a divisão por medida (SCRUM-62 CA2)", () => {
    const dia = injetora().dias[0];
    expect(dia.dia).toBe("2026-11-09");
    expect(dia.injetora!.doDia).toMatchObject({ boas: 276, perdidas: 6, ciclos: 564, areaM2: 400, eficiencia: 97.9 });
    expect(dia.injetora!.porMedida).toEqual([
      expect.objectContaining({ medida: 2, boas: 28, perdidas: 3, ciclos: 62, areaM2: 28 }),
      expect.objectContaining({ medida: 3, boas: 248, perdidas: 3, ciclos: 502, areaM2: 372 }),
    ]);
    expect(dia).toMatchObject({ valor: 276, meta: 270, acima: 6, produtivoMin: 634, paradoMin: 7, medidas: [2, 3], origens: ["Tablet Injetora"] });
  });

  it("resumo de 7 dias · Todas (SCRUM-63 CA1)", () => {
    const { resumo, dias } = injetora();
    expect(dias.map((d) => d.dia)).toEqual(["2026-11-09", "2026-11-06", "2026-11-05", "2026-11-04", "2026-11-03"]);
    expect(resumo).toMatchObject({ dias: 5, valor: 1346, meta: 270, areaM2: 2032.5, produtivoMin: 3096, paradoMin: 60 });
    expect(Math.round(resumo.mediaPorDia!)).toBe(269);
    expect(Math.round(resumo.mediaProdutivoMin!)).toBe(619);
    expect(resumo.injetora).toMatchObject({ boas: 1346, perdidas: 40, ciclos: 2762, eficiencia: 97.1 });
  });

  it("com 3 m: só dias com 3 m, produção só de 3 m e tempos do resumo nulos (SCRUM-62 CA5)", () => {
    const { dias, resumo } = injetora(3);
    expect(dias).toHaveLength(5);
    expect(dias[0]).toMatchObject({ valor: 248, valorDoDia: 276, acima: 6, areaM2: 372, produtivoMin: 634 });
    expect(dias[0].injetora!.filtrado).toMatchObject({ boas: 248, perdidas: 3, ciclos: 502, eficiencia: 98.8 });
    expect(resumo.produtivoMin).toBeNull();
    expect(resumo.paradoMin).toBeNull();
    const so2 = injetora(2);
    expect(so2.dias.map((d) => d.dia)).toEqual(["2026-11-09"]);
    expect(so2.resumo.injetora).toMatchObject({ boas: 28, perdidas: 3, eficiencia: 90.3 });
    expect(injetora(5).dias).toEqual([]);
    expect(injetora(5).resumo).toMatchObject({ dias: 0, valor: 0, mediaPorDia: null, produtivoMin: null });
  });

  it("hoje aparece em andamento, primeiro, com faltam (SCRUM-62 CA4, SCRUM-63 CA6)", () => {
    const h = injetora(null, AGORA_INJ_HOJE, "2026-11-10", [HOJE_INJETORA, ...DIAS_INJETORA]);
    expect(h.dias.map((d) => d.dia)).toEqual(["2026-11-10", "2026-11-09", "2026-11-06", "2026-11-05", "2026-11-04"]);
    expect(h.dias[0]).toMatchObject({ ehHoje: true, emAndamento: true, termino: null, valor: 80, faltam: 190 });
    // 07:05 → 10:00 = 175 min, 5 min parado.
    expect(h.dias[0].produtivoMin).toBe(170);
    expect(h.dias[1]).toMatchObject({ ehHoje: false, emAndamento: false });
  });

  it("a meta de cada dia é a vigente naquele dia", () => {
    const dados = dadosDoExemplo("inj", DIAS_INJETORA, janelaDe(-6, "2026-11-09", AGORA_INJ_TES));
    const h = montarHistorico({ ...dados, metas: [...dados.metas, { setorId: "inj", placasDia: 300, vigenteDe: "2026-11-06" }] });
    expect(h.dias.map((d) => d.meta)).toEqual([300, 300, 270, 270, 270]);
    expect(h.resumo.meta).toBe(300);
  });
});

describe("Montagem com os dados do protótipo", () => {
  const montagem = (medida: number | null = null) =>
    montarHistorico(dadosDoExemplo("mon", DIAS_MONTAGEM, janelaDe(-6, "2026-11-10", AGORA_MON)), medida);

  it("10/11, dia fechado com zero e dia lançado pelo RH (SCRUM-64 CA1–CA3)", () => {
    const [hoje, zero, rh] = montagem().dias;
    expect(hoje).toMatchObject({ valor: 127, faltam: 143, areaM2: 175, ritmo: 54, pctMeta: 47, emAndamento: true, produtivoMin: 141 });
    expect(hoje.origens).toEqual(["Tablet + botão ESP32"]);
    expect(hoje.montagem!.doDia.operadoras).toBe(3);
    expect(hoje.montagem!.porOperadora[0]).toEqual({
      nome: "Helena",
      total: 52,
      linhas: [
        { medida: 2, mesa: 1, placas: 31 },
        { medida: 3, mesa: 2, placas: 21 },
      ],
    });
    expect(hoje.montagem!.porOperadora.reduce((s, o) => s + o.total, 0)).toBe(127);
    expect(zero).toMatchObject({ dia: "2026-11-06", valor: 0, fechadoComZero: true, paraRevisar: true, inicio: null, origens: ["Tablet Montagem"] });
    expect(rh).toMatchObject({ valor: 342, acima: 72, semHorario: true, ritmo: null, origens: ["Lançado pelo RH"], areaM2: 513 });
    expect(rh.montagem!.doDia.operadoras).toBe(3);
    expect(rh.montagem!.porOperadora).toEqual([]);
  });

  it("resumo: média com o dia zerado, ritmo só com horário, destaque e para revisar (SCRUM-64 CA4)", () => {
    const { resumo } = montagem();
    expect(resumo).toMatchObject({ dias: 3, valor: 469, areaM2: 688 });
    expect(Math.round(resumo.mediaPorDia!)).toBe(156);
    expect(resumo.montagem).toEqual({ ritmo: 54, destaque: { nome: "Helena", placas: 52, dia: "2026-11-10" }, paraRevisar: 1 });
  });

  it("com 3 m: montadas, área e operadoras só de 3 m (SCRUM-64 CA5)", () => {
    const { dias, resumo } = montagem(3);
    expect(dias.map((d) => d.dia)).toEqual(["2026-11-10", "2026-11-05"]);
    expect(dias[0]).toMatchObject({ valor: 96, valorDoDia: 127, areaM2: 144, faltam: 143 });
    expect(dias[0].montagem!.porOperadora.map((o) => [o.nome, o.total])).toEqual([["Maiara", 44], ["Maria", 31], ["Helena", 21]]);
    expect(resumo.montagem!.paraRevisar).toBe(0);
    expect(montagem(5).resumo).toMatchObject({ dias: 0, valor: 0, mediaPorDia: null });
    expect(montagem(5).resumo.montagem).toEqual({ ritmo: null, destaque: null, paraRevisar: 0 });
  });
});

describe("Teste & Embalagem com os dados do protótipo", () => {
  const teste = (medida: number | null = null) =>
    montarHistorico(dadosDoExemplo("tes", DIAS_TESTE, janelaDe(-6, "2026-11-09", AGORA_INJ_TES)), medida);

  it("7 dias · Todas e o dia 09/11 (SCRUM-65 CA1, CA2)", () => {
    const { resumo, dias } = teste();
    expect(resumo.teste).toMatchObject({ testadas: 1662, embaladas: 1440, pacotes: 144, defeitos: 222, perdaPct: 13.4 });
    expect(resumo.teste!.pior).toEqual({ dia: "2026-11-09", perdaPct: 21.3 });
    expect(resumo).toMatchObject({ areaM2: 2200, produtivoMin: 2422, paradoMin: 220 });
    const d = dias[0];
    expect(d.teste!.doDia).toMatchObject({ testadas: 343, pacotes: 27, embaladas: 270, defeitos: 73, caninho: 41, cabecote: 32, perdaPct: 21.3 });
    expect(d).toMatchObject({ acima: 0, ritmo: 45, produtivoMin: 457, paradoMin: 38 });
    expect(d.teste!.porMedida.map((p) => [p.medida, p.pacotes, p.embaladas, p.areaM2])).toEqual([
      [2, 6, 60, 60],
      [3, 15, 150, 225],
      [4, 6, 60, 120],
    ]);
  });

  it("um dia só não tem 'pior' (SCRUM-65 CA5)", () => {
    const so = montarHistorico(dadosDoExemplo("tes", DIAS_TESTE.slice(0, 1), janelaDe(-6, "2026-11-09", AGORA_INJ_TES)));
    expect(so.resumo.teste!.pior).toBeNull();
  });

  it("pacote de 8 e de 10 de 3 m = 18 embaladas e 27 m² (SCRUM-62 CA3)", () => {
    const h = montarHistorico(
      dadosDoExemplo(
        "tes",
        [
          {
            dia: "2026-11-09",
            inicio: "07:00",
            fim: "16:00",
            origem: "tablet",
            tablet: "Tablet Teste",
            registros: [
              { tipo: "tes_pacote", quantidade: 1, placas: 8, medida: 3 },
              { tipo: "tes_pacote", quantidade: 1, placas: 10, medida: 3 },
            ],
          },
        ],
        janelaDe(-6, "2026-11-09", AGORA_INJ_TES),
      ),
    );
    expect(h.dias[0].teste!.doDia).toMatchObject({ embaladas: 18, pacotes: 2, areaM2: 27 });
  });
});

describe("invalidação das tags do dia (SCRUM-62 CA8)", () => {
  it("dia e mês de produção expiram na hora; o resto serve o anterior enquanto busca", async () => {
    const { perfilDaInvalidacao } = await import("../cache/tags");
    expect(perfilDaInvalidacao("dia:inj:2026-11-06")).toEqual({ expire: 0 });
    expect(perfilDaInvalidacao("mes:inj:2026-11")).toEqual({ expire: 0 });
    expect(perfilDaInvalidacao("estoque")).toBe("max");
  });
});
