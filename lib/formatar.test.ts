import { describe, expect, it } from "vitest";

import {
  formatarArea,
  formatarData,
  formatarDataCompleta,
  formatarDataCurta,
  formatarDuracao,
  formatarDuracaoLonga,
  formatarHora,
  formatarMedida,
  formatarNumero,
  formatarPct,
  formatarPorcentagem,
  plural,
} from "./formatar";

describe("número", () => {
  it("separa milhar com ponto (CA6)", () => {
    expect(formatarNumero(1346)).toBe("1.346");
    expect(formatarNumero(1234567)).toBe("1.234.567");
  });
  it("arredonda sem casas e usa vírgula com casas", () => {
    expect(formatarNumero(76.6)).toBe("77");
    expect(formatarNumero(1.5, 1)).toBe("1,5");
    expect(formatarNumero(2, 1)).toBe("2");
  });
  it("não mostra -0 nem número inválido", () => {
    expect(formatarNumero(-0)).toBe("0");
    expect(formatarNumero(Number.NaN)).toBe("—");
  });
});

describe("porcentagem", () => {
  it("fração com uma casa (CA6)", () => {
    expect(formatarPorcentagem(0.971)).toBe("97,1%");
    expect(formatarPorcentagem(0.28)).toBe("28%");
    expect(formatarPorcentagem(1.43)).toBe("143%");
    expect(formatarPorcentagem(null)).toBe("—");
  });
  it("valor já de 0 a 100", () => {
    expect(formatarPct(28)).toBe("28%");
    expect(formatarPct(86.25)).toBe("86,3%");
    expect(formatarPct(28.4, 0)).toBe("28%");
  });
});

describe("medida", () => {
  it("longa com a área (CA6)", () => {
    expect(formatarMedida(3)).toBe("3 m · 1,5 m²");
    expect(formatarMedida(2)).toBe("2 m · 1 m²");
    expect(formatarMedida(5, "longa")).toBe("5 m · 2,5 m²");
  });
  it("curta", () => {
    expect(formatarMedida(3, "curta")).toBe("3 m");
  });
  it("área", () => {
    expect(formatarArea(1.5)).toBe("1,5 m²");
    expect(formatarArea(1346)).toBe("1.346 m²");
  });
});

describe("duração", () => {
  it("curta (CA6)", () => {
    expect(formatarDuracao(634)).toBe("10h34");
    expect(formatarDuracao(7)).toBe("7min");
    expect(formatarDuracao(60)).toBe("1h00");
    expect(formatarDuracao(0)).toBe("0min");
    expect(formatarDuracao(-3)).toBe("0min");
  });
  it("longa", () => {
    expect(formatarDuracaoLonga(141)).toBe("2h 21min");
    expect(formatarDuracaoLonga(43)).toBe("43min");
  });
});

describe("data e hora no fuso da fábrica", () => {
  it("dia da semana e dia/mês", () => {
    // 10/11/2026 é uma terça.
    expect(formatarData("2026-11-10")).toBe("Terça, 10/11");
    expect(formatarDataCurta("2026-11-10")).toBe("ter 10/11");
    expect(formatarDataCompleta("2026-11-10")).toBe("10/11/2026");
  });
  it("instante perto da meia-noite cai no dia de São Paulo", () => {
    // 01:30 UTC de quarta = 22:30 de terça em São Paulo.
    const instante = new Date("2026-11-11T01:30:00Z");
    expect(formatarData(instante)).toBe("Terça, 10/11");
    expect(formatarHora(instante)).toBe("22:30");
  });
  it("hora com segundos", () => {
    expect(formatarHora(new Date("2026-11-10T12:49:57Z"), true)).toBe("09:49:57");
  });
});

describe("plural", () => {
  it("singular só com 1", () => {
    expect(plural(1, "placa")).toBe("1 placa");
    expect(plural(0, "pacote")).toBe("0 pacotes");
    expect(plural(1346, "placa")).toBe("1.346 placas");
    expect(plural(2, "operador", "operadores")).toBe("2 operadores");
  });
});
