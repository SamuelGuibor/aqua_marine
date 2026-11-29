// Desempenho do RH (SCRUM-69) sobre os dias de exemplo do protótipo, sem banco.
import { describe, expect, it } from "vitest";

import { CONFIG_EXEMPLO, DIAS_DESEMPENHO, entradaDoExemplo, entradaDoRegistroExemplo } from "../exemplos/desempenho-dados";
import {
  chaveDoRegistro,
  lerChaveDoRegistro,
  lerPeriodoDesempenho,
  mesesDoTrecho,
  montarDesempenho,
  montarRegistro,
  paradasPorMotivo,
  seloDoDesempenho,
  tituloDoDesempenho,
  trechoDeLeitura,
  trechoDoPeriodo,
} from "./desempenho";
import { resumoPausas } from "./pausas-resumo";
import { distribuicaoPorTamanho, placasPorPacote } from "./teste";

const mes = montarDesempenho(entradaDoExemplo("mes"));
const sete = montarDesempenho(entradaDoExemplo("7d"));

describe("período", () => {
  it("lê o período da URL (padrão Mês) e resolve os trechos até ontem", () => {
    expect(lerPeriodoDesempenho(undefined)).toBe("mes");
    expect(lerPeriodoDesempenho("7d")).toBe("7d");
    expect(lerPeriodoDesempenho("xyz")).toBe("mes");
    expect(trechoDoPeriodo("mes", "2026-11-10")).toEqual({ de: "2026-11-01", ate: "2026-11-09" });
    expect(trechoDoPeriodo("7d", "2026-11-10")).toEqual({ de: "2026-11-03", ate: "2026-11-09" });
    expect(trechoDeLeitura("2026-11-03")).toEqual({ de: "2026-10-27", ate: "2026-11-02" });
    expect(mesesDoTrecho("2026-10-27", "2026-11-02")).toEqual(["2026-10", "2026-11"]);
    // No dia 1 o mês ainda não tem dia fechado.
    const um = trechoDoPeriodo("mes", "2026-12-01");
    expect(um.de > um.ate).toBe(true);
  });

  it("título e selo (SCRUM-70 CA1)", () => {
    expect(tituloDoDesempenho("mes", "2026-11-10")).toBe("Novembro de 2026");
    expect(tituloDoDesempenho("ano", "2026-11-10")).toBe("Ano de 2026");
    expect(mes.titulo).toBe("Novembro de 2026");
    expect(mes.selo).toBe("5 dias · até 09/11");
    expect(sete.selo).toBe("03/11 a 09/11");
    expect(seloDoDesempenho("mes", "2026-11-01", "2026-11-01", ["2026-11-01"])).toBe("1 dia · até 01/11");
  });

  it("chave do registro na URL", () => {
    expect(chaveDoRegistro("inj", "2026-11-09")).toBe("inj-0911");
    expect(lerChaveDoRegistro("inj-0911", mes.dias, "2026-11-10")).toEqual({ setor: "inj", dia: "2026-11-09" });
    expect(lerChaveDoRegistro("mon-0211", mes.dias, "2026-11-10")).toEqual({ setor: "mon", dia: "2026-11-02" });
    expect(lerChaveDoRegistro("abc", mes.dias, "2026-11-10")).toBeNull();
  });
});

describe("desempenho('mes') com os 5 dias do protótipo", () => {
  it("números do período (CA1)", () => {
    expect(mes.dias).toEqual(["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-09"]);
    expect(mes.numeros).toMatchObject({
      placas: 4640,
      areaM2: 7313,
      m2PorPlaca: 1.58,
      perdas: 262,
      perdasPct: 5.34,
      produtivoMin: 8271,
      paradoMin: 281,
      produtivoPct: 96.7,
    });
  });

  it("metas do mês (CA2): meta vigente e dias úteis", () => {
    expect(mes.metas).toMatchObject({ diasUteis: 21, decorridos: 6, restantes: 15, esperadoPct: 28.6, metaIgual: 5670 });
    const [inj, mon, tes] = mes.metas.setores;
    expect(inj).toMatchObject({ feito: 1504, metaMes: 5670, pct: 27, fazDia: 301, precisaDia: 278, fechaEm: 6016, aFrente: true });
    expect(mon).toMatchObject({ feito: 1696, pct: 30, fazDia: 339, precisaDia: 265, fechaEm: 6784, aFrente: true });
    expect(tes).toMatchObject({ feito: 1440, pct: 25, fazDia: 288, precisaDia: 282, fechaEm: 5760, aFrente: true });
  });

  it("metas: meta que muda no meio do mês e dias úteis do banco", () => {
    const outra = montarDesempenho(
      entradaDoExemplo("mes", {
        config: {
          ...CONFIG_EXEMPLO,
          diasUteis: 20,
          metas: [...CONFIG_EXEMPLO.metas, { setorId: "inj", placasDia: 300, vigenteDe: "2026-11-16" }],
        },
      }),
    );
    const inj = outra.metas.setores[0];
    // 21 dias seg–sex: 10 com 270 e 11 com 300 → média 285,71 × 20 dias úteis = 5.714.
    expect(inj.metaMes).toBe(5714);
    expect(outra.metas).toMatchObject({ diasUteis: 20, restantes: 14, metaIgual: null });
    expect(inj.precisaDia).toBe(Math.ceil((5714 - 1504) / 14));
  });

  it("série por dia (CA3)", () => {
    expect(mes.serie.dias.map((d) => d.valor)).toEqual([801, 695, 565, 415, 660]);
    expect(Math.round(mes.serie.media!)).toBe(627);
    expect(mes.serie.meta).toBe(540);
    expect(mes.serie.naMeta).toBe(4);
    const ultimo = mes.serie.dias.at(-1)!;
    expect(ultimo).toMatchObject({ dia: "2026-11-09", semana: "seg", variacao: 59, areaM2: 1057.5, naMeta: true });
    expect(mes.serie.dias[3]).toMatchObject({ valor: 415, naMeta: false, variacao: -27 });
    expect(mes.serie.dias[0].variacao).toBeNull();
  });

  it("7 dias e Mês mostram os mesmos números com estes dados", () => {
    expect(sete.numeros).toEqual(mes.numeros);
    expect(sete.titulo).toBe("Últimos 7 dias");
  });

  it("por medida: 3 m troca os quatro números (SCRUM-70 CA4)", () => {
    const tres = mes.porMedida.find((m) => m.medida === 3)!;
    expect(tres).toMatchObject({ placasBoas: 2343, areaM2: 3514.5, perdas: 210, perdasPct: 8.2, participacaoPct: 75, totalBoas: 3136 });
    expect(mes.porMedida.map((m) => [m.medida, m.placasBoas, m.perdas])).toEqual([
      [2, 386, 30],
      [3, 2343, 210],
      [4, 407, 22],
      [5, 0, 0],
    ]);
    // O total das perdas é a soma das medidas.
    expect(mes.porMedida.reduce((s, m) => s + m.perdas, 0)).toBe(mes.numeros.perdas);
  });

  it("composição (SCRUM-72 CA1)", () => {
    expect(mes.composicao.medidas.map((m) => [m.medida, m.placas])).toEqual([
      [3, 2343],
      [4, 407],
      [2, 386],
      [5, 0],
    ]);
    expect(mes.composicao.medidas.find((m) => m.medida === 2)).toMatchObject({ perdas: 30, taxa: 7.2 });
    expect(mes.composicao.medidas.find((m) => m.medida === 4)).toMatchObject({ perdas: 22, taxa: 5.1 });
    expect(mes.composicao.totalMedidas).toBe(3136);
    expect(mes.composicao.operadoras).toEqual([
      { nome: "Maiara", montadas: 766, pct: 45 },
      { nome: "Helena", montadas: 413, pct: 24 },
      { nome: "Maria", montadas: 364, pct: 21 },
      { nome: "Daniel", montadas: 153, pct: 9 },
    ]);
    expect(mes.composicao.setores).toEqual([
      { setorId: "inj", valor: 1504, areaM2: 2598.5 },
      { setorId: "mon", valor: 1696, areaM2: 2554.5 },
      { setorId: "tes", valor: 1440, areaM2: 2160 },
    ]);
  });

  it("eficiência e tempo (SCRUM-72 CA3 a CA5)", () => {
    expect(mes.eficiencia).toMatchObject({
      eficienciaInj: 97.4,
      aprovacao: 86.6,
      produtivoMin: 8271,
      paradoMin: 281,
      caninho: 67,
      cabecote: 155,
      placasPorPacote: 9.9,
      pacotes: [
        { placasPorPacote: 10, pacotes: 136 },
        { placasPorPacote: 8, pacotes: 10 },
      ],
      ciclos: 2762,
      placasPorHora: 34,
    });
    expect(mes.eficiencia.paradas.map((p) => [p.nome, p.minutos])).toEqual([
      ["Manutenção", 106],
      ["Falta de material", 65],
      ["Troca de medida", 48],
      ["outros", 62],
    ]);
    expect(mes.eficiencia.paradas.reduce((s, p) => s + p.minutos, 0)).toBe(mes.eficiencia.paradoMin);
    // O parado é o mesmo número de RH · Pausas (`resumoPausas`, SCRUM-77 CA6 / 78 CA7) e o de `temposDoDia`.
    const pausas = entradaDoExemplo("mes").extras.pausas.map((p) => ({ ...p, planejada: false, avisoEm: null }));
    expect(resumoPausas(pausas, { agora: new Date("2026-11-10T12:00:00Z") }).tempoParadoMin).toBe(mes.numeros.paradoMin);
  });

  it("matriz: células, % da meta do dia e origem (SCRUM-71 CA4 e CA5)", () => {
    expect(mes.celulas["inj:2026-11-09"]).toMatchObject({ valor: 276, pctMeta: 102, origem: "tablet", origens: ["Tablet Injetora"] });
    expect(mes.celulas["mon:2026-11-09"]).toMatchObject({ valor: 390, pctMeta: 144 });
    expect(mes.celulas["tes:2026-11-09"]).toMatchObject({ valor: 270, pctMeta: 100 });
    expect(mes.celulas["mon:2026-11-06"]).toMatchObject({ valor: 185, pctMeta: 69 });
    expect(mes.celulas["mon:2026-11-05"]).toMatchObject({ origem: "rh", origens: ["Tablet Montagem", "Lançado pela Administração"] });
    expect(mes.origens).toEqual(["Tablet Injetora", "Tablet Montagem", "Tablet Teste/Embalagem", "Lançado pela Administração"]);
    expect(mes.operadoras).toEqual(["Maiara", "Helena", "Maria", "Daniel"]);
  });

  it("mês sem nenhum dia de produção: vazio, sem dividir por zero (CA8)", () => {
    const vazio = montarDesempenho(entradaDoExemplo("mes", { dias: { inj: [], mon: [], tes: [] } }));
    expect(vazio.semDados).toBe(true);
    expect(vazio.numeros).toMatchObject({ placas: 0, m2PorPlaca: null, perdasPct: null, produtivoPct: null });
    expect(vazio.serie).toMatchObject({ dias: [], media: null, naMeta: 0, meta: 540 });
    expect(vazio.eficiencia).toMatchObject({ eficienciaInj: null, aprovacao: null, placasPorPacote: null, placasPorHora: null, paradas: [] });
    expect(vazio.metas.setores[0]).toMatchObject({ feito: 0, pct: 0, fazDia: null, fechaEm: 0, aFrente: false });
    expect(vazio.porMedida.every((m) => m.perdasPct === null && m.participacaoPct === null)).toBe(true);
  });

  it("o dia de hoje não entra (CA7)", () => {
    const comHoje = {
      ...DIAS_DESEMPENHO,
      inj: [...DIAS_DESEMPENHO.inj, { ...DIAS_DESEMPENHO.inj[4], dia: "2026-11-10", fim: null }],
    };
    const d = montarDesempenho(entradaDoExemplo("mes", { dias: comHoje }));
    expect(d.numeros.placas).toBe(4640);
    expect(d.celulas["inj:2026-11-10"]).toBeUndefined();
  });
});

describe("placas por pacote (CA6)", () => {
  it("embaladas ÷ pacotes com uma casa e uma faixa por tamanho", () => {
    expect(placasPorPacote(136 * 10 + 10 * 8, 146)).toBe(9.9);
    const d = distribuicaoPorTamanho([
      { placasPorPacote: 10, pacotes: 136 },
      { placasPorPacote: 8, pacotes: 10 },
    ]);
    expect(d.grupos).toHaveLength(2);
    expect(d.texto).toBe("com 10: 136 · com 8: 10");
    expect(placasPorPacote(270, 27)).toBe(10);
  });
});

describe("paradas por motivo", () => {
  it("três maiores + outros; o resto do parado vai para outros", () => {
    const p = (categoriaId: string, minutos: number) => ({ setorId: "inj" as const, dia: "2026-11-03", inicio: "", fim: "", categoriaId, categoria: categoriaId, cor: null, minutos });
    expect(paradasPorMotivo([p("a", 10), p("b", 5)], 20).map((x) => [x.id, x.minutos])).toEqual([["a", 10], ["b", 5], ["outros", 5]]);
    expect(paradasPorMotivo([p("a", 10)], 10).map((x) => x.id)).toEqual(["a"]);
  });
});

describe("registroDoDia (CA5)", () => {
  it("Injetora 09/11", () => {
    const r = montarRegistro(entradaDoRegistroExemplo("inj", "2026-11-09"));
    expect(r.injetora).toMatchObject({
      boas: 276,
      perdidas: 6,
      ciclos: 564,
      vazios: 6,
      ciclosPerdidos: 6,
      areaM2: 400,
      eficiencia: 97.9,
      taxaErro: 2.1,
      placasPorHora: 26,
      ciclosPorHora: 53,
      tempoPorPlaca: 138,
    });
    expect(r.injetora!.porMedida).toEqual([
      { medida: 2, boas: 28, perdidas: 3 },
      { medida: 3, boas: 248, perdidas: 3 },
    ]);
    expect(r).toMatchObject({ semana: "segunda", chave: "inj-0911", valor: 276, meta: 270, pctMeta: 102, origens: ["Tablet Injetora"] });
    expect(r.medidas).toEqual([2, 3]);
    expect(r.produtivoMin).toBe(634);
  });

  it("Teste & Embalagem 09/11", () => {
    const r = montarRegistro(entradaDoRegistroExemplo("tes", "2026-11-09"));
    expect(r.teste).toMatchObject({ testadas: 343, embaladas: 270, defeitos: 73, perdaPct: 21.3, pacotes: 27, placasPorPacote: 10, ritmo: 45, caninho: 41, cabecote: 32 });
  });

  it("Montagem 09/11 por operadora e sem dados", () => {
    const r = montarRegistro(entradaDoRegistroExemplo("mon", "2026-11-09"));
    expect(r.montagem!.porOperadora.map((o) => [o.nome, o.total])).toEqual([["Maiara", 170], ["Helena", 100], ["Maria", 70], ["Daniel", 50]]);
    expect(r).toMatchObject({ valor: 390, pctMeta: 144 });
    expect(r.montagem).toMatchObject({ ritmo: 39, operadoras: 4 });
    const vazio = montarRegistro(entradaDoRegistroExemplo("mon", "2026-11-02"));
    expect(vazio).toMatchObject({ semDados: true, valor: 0, pctMeta: null, meta: 270 });
    expect(vazio.totais.mon.map((m) => m.placas)).toEqual([0, 0, 0, 0]);
  });
});
