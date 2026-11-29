import { describe, expect, it } from "vitest";

import { centroDaColuna, maiorValor, marcas, posicao, posicaoEntre, tetoDoEixo } from "./escala";

describe("tetoDoEixo", () => {
  it("arredonda para cima num passo redondo", () => {
    // Barras por dia do Desempenho: o protótipo usa 900 para 801.
    expect(tetoDoEixo(801)).toBe(900);
    // Pacotes por dia: 36 → 40.
    expect(tetoDoEixo(36)).toBe(40);
    expect(tetoDoEixo(384)).toBe(400);
    expect(tetoDoEixo(4.1)).toBe(5);
  });

  it("valor já redondo fica igual", () => {
    expect(tetoDoEixo(900)).toBe(900);
    expect(tetoDoEixo(10)).toBe(10);
    expect(tetoDoEixo(1000)).toBe(1000);
  });

  it("valor que começa com 1 usa meio passo", () => {
    expect(tetoDoEixo(120)).toBe(150);
    expect(tetoDoEixo(160)).toBe(200);
  });

  it("aplica a folga antes de arredondar", () => {
    // Perdas até 10,0% com 25% de folga para o rótulo: 12,5 → 15.
    expect(tetoDoEixo(10, { folga: 0.25 })).toBe(15);
  });

  it("respeita o passo fixo", () => {
    expect(tetoDoEixo(384, { passo: 100 })).toBe(400);
    expect(tetoDoEixo(384, { passo: 250 })).toBe(500);
  });

  it("zero, negativo e inválido dão um teto mínimo (nunca divide por zero)", () => {
    expect(tetoDoEixo(0)).toBe(1);
    expect(tetoDoEixo(-5)).toBe(1);
    expect(tetoDoEixo(Number.NaN)).toBe(1);
    expect(tetoDoEixo(0, { passo: 100 })).toBe(100);
  });
});

describe("posicao", () => {
  it("valor zero fica na base", () => {
    expect(posicao(0, 900)).toBe(0);
  });

  it("meta 540 num eixo de 900 fica em 60%", () => {
    expect(posicao(540, 900)).toBe(60);
    // Só 415 termina abaixo da linha da meta (CA3).
    const dias = [801, 695, 565, 415, 660];
    expect(dias.filter((d) => posicao(d, 900) < posicao(540, 900))).toEqual([415]);
  });

  it("valor acima do teto trava em 100", () => {
    expect(posicao(1200, 900)).toBe(100);
    // Anel de 143%: o preenchimento não dá segunda volta.
    expect(posicao(143, 100)).toBe(100);
  });

  it("negativo, nulo e teto inválido viram 0", () => {
    expect(posicao(-10, 900)).toBe(0);
    expect(posicao(null, 900)).toBe(0);
    expect(posicao(undefined, 900)).toBe(0);
    expect(posicao(50, 0)).toBe(0);
    expect(posicao(50, Number.NaN)).toBe(0);
  });
});

describe("posicaoEntre", () => {
  it("mapeia a faixa e trava nas pontas", () => {
    expect(posicaoEntre(5, 0, 10)).toBe(50);
    expect(posicaoEntre(-1, 0, 10)).toBe(0);
    expect(posicaoEntre(20, 0, 10)).toBe(100);
    expect(posicaoEntre(5, 10, 10)).toBe(0);
  });
});

describe("marcas, maiorValor e centroDaColuna", () => {
  it("divide o eixo em partes iguais", () => {
    expect(marcas(500, 5)).toEqual([0, 100, 200, 300, 400, 500]);
    expect(marcas(0.3, 3)).toEqual([0, 0.1, 0.2, 0.3]);
  });

  it("acha o maior valor ignorando inválidos", () => {
    expect(maiorValor([801, 695, null, Number.NaN, 415])).toBe(801);
    expect(maiorValor([])).toBe(0);
  });

  it("põe o ponto no meio de cada coluna", () => {
    expect([0, 1, 2, 3, 4].map((i) => centroDaColuna(i, 5))).toEqual([10, 30, 50, 70, 90]);
    expect(centroDaColuna(0, 0)).toBe(0);
  });
});
