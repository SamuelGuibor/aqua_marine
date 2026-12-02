import { describe, expect, it } from "vitest";

import { estadoDeExemplo, hora, idDaOperadora, MESAS_DO_QUADRO } from "@/lib/exemplos/montagem";

import {
  juntar,
  mesasPendentes,
  minutosDoDia,
  raiasDaMontagem,
  resumoDoDia,
  textoDaPilula,
  textoDeMesas,
  textoDoAlerta,
} from "./montagem";

const mesa = (numero: number, operadoraId: string | null, medidaId: number | null) => ({
  numero,
  operadoraId,
  medidaId,
});

describe("textos das mesas", () => {
  it("junta com vírgulas e 'e'", () => {
    expect(juntar([])).toBe("");
    expect(juntar([5])).toBe("5");
    expect(juntar([5, 6])).toBe("5 e 6");
    expect(juntar([5, 6, 7])).toBe("5, 6 e 7");
  });

  it("Mesa / Mesas / sem mesa, em ordem", () => {
    expect(textoDeMesas([3])).toBe("Mesa 3");
    expect(textoDeMesas([2, 1])).toBe("Mesas 1 e 2");
    expect(textoDeMesas([])).toBe("sem mesa");
  });

  it("alerta: singular, plural e três ou mais", () => {
    expect(textoDoAlerta([mesa(5, null, null)])).toBe(
      "Mesa 5 sem operadora e tamanho: os apertos dela não contam até configurar.",
    );
    expect(textoDoAlerta([mesa(6, null, null), mesa(5, null, null)])).toBe(
      "Mesas 5 e 6 sem operadora e tamanho: os apertos delas não contam até configurar.",
    );
    expect(textoDoAlerta([5, 6, 7].map((n) => mesa(n, null, null)))).toBe(
      "Mesas 5, 6 e 7 sem operadora e tamanho: os apertos delas não contam até configurar.",
    );
  });

  it("alerta: diz o que falta em cada mesa", () => {
    expect(textoDoAlerta([mesa(2, "a", null)])).toBe(
      "Mesa 2 sem tamanho: os apertos dela não contam até configurar.",
    );
    expect(textoDoAlerta([mesa(1, null, 2), mesa(4, "a", null), mesa(5, null, 2)])).toBe(
      "Mesas 1 e 5 sem operadora e Mesa 4 sem tamanho: os apertos delas não contam até configurar.",
    );
    expect(textoDoAlerta([mesa(1, "a", 1)])).toBeNull();
  });

  it("pílula da Montagem (CA5)", () => {
    expect(textoDaPilula([mesa(5, null, null), mesa(6, null, null)])).toBe("Mesas 5 e 6 sem operadora · configurar");
    expect(textoDaPilula([mesa(5, null, null)])).toBe("Mesa 5 sem operadora · configurar");
    expect(textoDaPilula([mesa(3, "a", null)])).toBe("Mesa 3 sem tamanho · configurar");
    expect(textoDaPilula([mesa(1, "a", 1)])).toBeNull();
  });

  it("pendentes por número, com o que falta", () => {
    expect(mesasPendentes([mesa(6, null, 1), mesa(1, "a", 1), mesa(5, "a", null)])).toEqual([
      { numero: 5, falta: "tamanho" },
      { numero: 6, falta: "operadora" },
    ]);
  });
});

describe("contas da Montagem (CA3 do SCRUM-54)", () => {
  const estado = estadoDeExemplo({ mesas: MESAS_DO_QUADRO });

  it("resumo do dia: 127 de 270, 47%, faltam 143, 54/h, 12:00, 175 m²", () => {
    expect(minutosDoDia(estado)).toBe(141.5);
    expect(resumoDoDia(estado)).toEqual({
      total: 127,
      meta: 270,
      pct: 47,
      faltam: 143,
      ritmo: 54,
      bateMeta: "12:00",
      ultimoPulso: hora("09:17:24"),
      areaM2: 175,
    });
  });

  it("raias na ordem Helena 52 (41%), Maiara 44 (35%), Maria 31 (24%), com as mesmas horas do setor", () => {
    const raias = raiasDaMontagem(estado);
    expect(raias.map((r) => [r.nome, r.total, r.pctDoDia, r.ritmo])).toEqual([
      ["Helena", 52, 41, 22],
      ["Maiara", 44, 35, 19],
      ["Maria", 31, 24, 13],
    ]);
    expect(raias[0].mesas.map((m) => [m.numero, m.metros, m.quantidade])).toEqual([
      [1, 2, 31],
      [2, 3, 21],
    ]);
  });

  it("mesa sem operadora ou tamanho não entra em raia nenhuma", () => {
    const numeros = raiasDaMontagem(estado).flatMap((r) => r.mesas.map((m) => m.numero));
    expect(numeros).toEqual([1, 2, 3, 4]);
  });

  it("ordem fixa: produzir mais não muda o lugar da raia (segue a primeira mesa)", () => {
    const depois = estadoDeExemplo({
      mesas: MESAS_DO_QUADRO.map((m) => (m.numero === 4 ? { ...m, placas: 45 } : m)),
    });
    expect(raiasDaMontagem(depois).map((r) => r.nome)).toEqual(["Helena", "Maiara", "Maria"]);
  });

  it("CA4: trocar a mesa 3 de operadora deixa as 44 com Maiara e a raia nova começa do zero", () => {
    const trocada = estadoDeExemplo({
      mesas: MESAS_DO_QUADRO.map((m) => (m.numero === 3 ? { ...m, operadora: "Joana", placas: 2 } : m)),
      operadoras: ["Maiara"],
      outrasPlacas: [{ operadora: "Maiara", mesa: 3, metros: 3, placas: 44 }],
    });
    const raias = raiasDaMontagem(trocada);
    // Maiara saiu da mesa: sem raia, mas as 44 continuam no total do dia e no % das outras.
    expect(raias.map((r) => [r.nome, r.total])).toEqual([
      ["Helena", 52],
      ["Joana", 2],
      ["Maria", 31],
    ]);
    expect(resumoDoDia(trocada).total).toBe(129);
    expect(raias.find((r) => r.operadoraId === idDaOperadora("Joana"))?.mesas[0].quantidade).toBe(2);
  });

  it("CA6: meta batida e dia zerado", () => {
    const batida = estadoDeExemplo({
      mesas: MESAS_DO_QUADRO.map((m) => (m.numero === 1 ? { ...m, placas: 200 } : m)),
    });
    expect(resumoDoDia(batida)).toMatchObject({ faltam: null, bateMeta: "batida", pct: 110 });

    const zero = estadoDeExemplo({ mesas: MESAS_DO_QUADRO.map((m) => ({ ...m, placas: 0, pulso: undefined })) });
    expect(resumoDoDia(zero)).toMatchObject({ total: 0, bateMeta: "—", ultimoPulso: null, areaM2: 0 });
    expect(raiasDaMontagem(zero).map((r) => r.pctDoDia)).toEqual([0, 0, 0]);
  });
});
