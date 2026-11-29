// Textos da tela RH · Desempenho (SCRUM-70 a 72) com os dados de exemplo do protótipo.
import { describe, expect, it } from "vitest";

import { montarDesempenho } from "@/lib/dominio/desempenho";
import { entradaDoExemplo } from "@/lib/exemplos/desempenho-dados";

import { chipsDosFiltros, contarFiltros, contarMaisFiltros, FILTROS_PADRAO, lerFiltros, paraParametros } from "./filtros";
import {
  blocosDeEficiencia,
  cartaoMeta,
  celulaCasa,
  leituraDoDia,
  leituraPadrao,
  legendaDasMetas,
  linhasDeMedida,
  linhasDeOperadora,
  linhasDeSetor,
  numerosDoTopo,
} from "./textos";

const d = montarDesempenho(entradaDoExemplo("mes"));

describe("números do topo (SCRUM-70 CA1 e CA4)", () => {
  it("sem medida", () => {
    expect(numerosDoTopo(d, null).map((n) => [n.rotulo, n.valor, n.unidade ?? "", n.nota])).toEqual([
      ["Placas", "4.640", "", "3 setores somados"],
      ["Área", "7.313", "m²", "1,58 m² por placa"],
      ["Perdas", "5,34%", "", "262 placas"],
      ["Tempo produtivo", "137h51", "", "96,7% · 4h41 parado"],
    ]);
    const perdas = numerosDoTopo(d, null)[2];
    expect(perdas.tom).toBe("perda");
    expect(perdas.mini?.pontos).toHaveLength(5);
    expect(perdas.mini?.tendencia).toMatch(/^\d+,\d% → \d+,\d%$/);
  });

  it("com 3 m", () => {
    expect(numerosDoTopo(d, 3).map((n) => [n.rotulo, n.valor, n.nota])).toEqual([
      ["Placas boas", "2.343", "3 m · 1,5 m²"],
      ["Área", "3.514,5", "nesta medida"],
      ["Perdas", "8,2%", "210 placas"],
      ["Participação", "75%", "das 3.136 placas"],
    ]);
  });
});

describe("metas do mês (SCRUM-70 CA2 e CA3)", () => {
  it("cartões com estado, faz/precisa/fecha em e aria-label que termina em Abrir metas.", () => {
    const [inj, mon, tes] = d.metas.setores.map((m) => cartaoMeta(m, d.metas));
    expect([inj.pct, inj.feito, inj.faz, inj.precisa, inj.fechaEm, inj.estado]).toEqual(["27%", "1.504 / 5.670", "301", "278", "6.016", "à frente"]);
    expect([mon.pct, mon.faz, mon.precisa, mon.fechaEm]).toEqual(["30%", "339", "265", "6.784"]);
    expect([tes.pct, tes.faz, tes.precisa, tes.fechaEm]).toEqual(["25%", "288", "282", "5.760"]);
    for (const c of [inj, mon, tes]) expect(c.rotulo.endsWith("Abrir metas.")).toBe(true);
    expect(legendaDasMetas(d.metas)).toEqual(["5.670 por setor", "15 dias úteis restantes"]);
  });

  it("projeção abaixo da meta: atrás e sem bater", () => {
    const atras = cartaoMeta({ ...d.metas.setores[0], fechaEm: 5000, aFrente: false, projecaoPct: 88 }, d.metas);
    expect(atras).toMatchObject({ estado: "atrás", bate: false, fechaEm: "5.000" });
    expect(atras.rotulo).toContain("abaixo da meta");
  });
});

describe("por dia (SCRUM-71 CA1 e CA2)", () => {
  it("leituras", () => {
    expect(leituraPadrao(d)).toBe("4 de 5 dias na meta · média 627/dia");
    expect(leituraDoDia(d.serie.dias.at(-1)!)).toBe("09/11 · 660 placas · 1.057,5 m² · ▲ 59%");
  });
});

describe("composição e eficiência (SCRUM-72)", () => {
  it("linhas dos três grupos", () => {
    expect(linhasDeMedida(d).map((l) => [l.nome, l.texto, l.extra])).toEqual([
      ["3 m", "2.343", "210 · 8,2%"],
      ["4 m", "407", "22 · 5,1%"],
      ["2 m", "386", "30 · 7,2%"],
      ["5 m", "0", "sem produção"],
    ]);
    expect(linhasDeOperadora(d).map((l) => [l.nome, l.texto, l.extra])).toEqual([
      ["Maiara", "766", "45%"],
      ["Helena", "413", "24%"],
      ["Maria", "364", "21%"],
      ["Daniel", "153", "9%"],
    ]);
    expect(linhasDeSetor(d).map((l) => [l.nome, l.texto, l.extra])).toEqual([
      ["Injetora", "1.504", "2.598,5 m²"],
      ["Montagem", "1.696", "2.554,5 m²"],
      ["Teste & Emb.", "1.440", "2.160 m²"],
    ]);
  });

  it("seis blocos (CA3 a CA5)", () => {
    const b = blocosDeEficiencia(d);
    expect(b.map((x) => [x.rotulo, x.numero, x.apoio ?? ""])).toEqual([
      ["EFICIÊNCIA INJETORA", "97,4%", ""],
      ["APROVAÇÃO NO TESTE", "86,6%", ""],
      ["TEMPO", "137h51", "produtivo"],
      ["DEFEITOS DO TESTE", "70%", "cabeçote"],
      ["PLACAS POR PACOTE", "9,9", "média · padrão 10"],
      ["PARADAS POR MOTIVO", "1h46", "manutenção"],
    ]);
    expect(b[1].tom).toBe("atencao");
    expect(b[0].tom).toBe("boa");
    expect(b[4].partes.map((p) => [p.rotulo, p.texto])).toEqual([["com 10", "136"], ["com 8", "10"]]);
    expect(b[5].partes.map((p) => [p.rotulo, p.texto])).toEqual([
      ["manutenção", "1h46"],
      ["falta de material", "1h05"],
      ["troca de medida", "48 min"],
      ["outros", "1h02"],
    ]);
    expect(b[3].partes.map((p) => p.texto)).toEqual(["67", "155"]);
  });
});

describe("matriz e filtros", () => {
  it("célula casa com medida e origem; sem dados nunca casa com filtro", () => {
    const c = d.celulas["mon:2026-11-05"];
    expect(celulaCasa(c, { medida: 3, origem: null })).toBe(true);
    expect(celulaCasa(c, { medida: 2, origem: null })).toBe(false);
    expect(celulaCasa(c, { medida: null, origem: "Lançado pela Administração" })).toBe(true);
    expect(celulaCasa(d.celulas["inj:2026-11-09"], { medida: null, origem: "Lançado pela Administração" })).toBe(false);
    expect(celulaCasa(undefined, { medida: 3, origem: null })).toBe(false);
    expect(celulaCasa(undefined, { medida: null, origem: null })).toBe(true);
  });

  it("filtros na URL, chips e selos (SCRUM-70 CA6)", () => {
    const f = lerFiltros(new URLSearchParams("periodo=7d&medida=3&setor=mon&operadora=Maiara&origem=Tablet+Injetora&dia=2026-11-09&aba=ops"));
    expect(f).toEqual({ periodo: "7d", medida: 3, setor: "mon", operadora: "Maiara", origem: "Tablet Injetora", dia: "2026-11-09", aba: "ops" });
    expect(contarFiltros(f)).toBe(5);
    expect(contarMaisFiltros(f)).toBe(2);
    expect(contarFiltros(FILTROS_PADRAO)).toBe(0);
    expect(contarFiltros({ ...FILTROS_PADRAO, periodo: "ano" })).toBe(1);
    expect(chipsDosFiltros(f).map((c) => [c.rotulo, c.soCelular])).toEqual([
      ["7 dias", true],
      ["3 m", true],
      ["Montagem", true],
      ["Maiara", false],
      ["Tablet Injetora", false],
    ]);
    expect(paraParametros({ periodo: "mes", medida: null, aba: "med" })).toEqual({ periodo: null, medida: null, aba: null });
    expect(lerFiltros(new URLSearchParams("medida=abc&setor=xyz"))).toEqual(FILTROS_PADRAO);
  });
});
