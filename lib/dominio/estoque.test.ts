import { describe, expect, it } from "vitest";

import {
  distribuirDisponivel,
  type OPParaReserva,
  ordemDeReserva,
  pacotesPorDia,
  placasDe,
  placasPorPacote,
  saldo,
  situacaoDoEstoque,
} from "./estoque";

const op = (id: string, numero: number, dataEntrega: string | null, pedidos: number, reservados = 0, expedidos = 0): OPParaReserva => ({
  id,
  numero,
  dataEntrega,
  pedidos,
  reservados,
  expedidos,
});

describe("saldo e situação (SCRUM-58 CA7)", () => {
  it("disponível = físico − reservado", () => {
    expect(saldo({ pacotes: 384, reservado: 100, placas: 3840 })).toEqual({
      fisico: 384,
      reservado: 100,
      disponivel: 284,
      placas: 3840,
    });
  });

  it("sem movimento = sem dados; abaixo do mínimo pelo disponível; senão OK", () => {
    expect(situacaoDoEstoque({ movimentos: 0, disponivel: 0, minimo: 10 })).toBe("sem_dados");
    expect(situacaoDoEstoque({ movimentos: 3, disponivel: 9, minimo: 10 })).toBe("abaixo_do_minimo");
    expect(situacaoDoEstoque({ movimentos: 3, disponivel: 10, minimo: 10 })).toBe("ok");
    expect(situacaoDoEstoque({ movimentos: 3, disponivel: 0, minimo: null })).toBe("ok");
  });

  it("placas pela média real do estoque; 10 sem estoque", () => {
    expect(placasPorPacote({ fisico: 4, placas: 38 })).toBe(9.5);
    expect(placasDe(10, { fisico: 4, placas: 38 })).toBe(95);
    expect(placasPorPacote({ fisico: 0, placas: 0 })).toBe(10);
  });
});

describe("reserva automática por data de entrega (SCRUM-58 CA4, CA7)", () => {
  it("ordem: entrega mais próxima, sem data no fim, empate pelo número", () => {
    const lista = [op("c", 3, null, 1), op("b", 2, "2026-12-01", 1), op("a", 9, "2026-11-20", 1), op("d", 1, "2026-12-01", 1)];
    expect(lista.sort(ordemDeReserva).map((o) => o.id)).toEqual(["a", "d", "b", "c"]);
  });

  it("disponível positivo enche a falta de cada OP na ordem, até o pedido", () => {
    const ops = [op("tarde", 1, "2026-12-10", 10), op("cedo", 2, "2026-11-30", 5, 2), op("cheia", 3, "2026-11-01", 4, 3, 1)];
    expect(distribuirDisponivel(6, ops)).toEqual([
      { opId: "cedo", delta: 3 },
      { opId: "tarde", delta: 3 },
    ]);
  });

  it("o exemplo do CA4: OP de 10 com 4 reservados recebe as 6 que entram", () => {
    expect(distribuirDisponivel(6, [op("op", 1, null, 10, 4)])).toEqual([{ opId: "op", delta: 6 }]);
    expect(distribuirDisponivel(0, [op("op", 1, null, 10, 4)])).toEqual([]);
  });

  it("disponível negativo libera de trás para frente, só o que está reservado", () => {
    const ops = [op("cedo", 1, "2026-11-20", 10, 10), op("tarde", 2, "2026-12-20", 10, 2)];
    expect(distribuirDisponivel(-3, ops)).toEqual([
      { opId: "tarde", delta: -2 },
      { opId: "cedo", delta: -1 },
    ]);
  });
});

describe("pacotes por dia (SCRUM-58 CA8)", () => {
  const exemplo = [
    { dia: "2026-11-03", pacotes: 36 },
    { dia: "2026-11-04", pacotes: 33 },
    { dia: "2026-11-05", pacotes: 25 },
    { dia: "2026-11-06", pacotes: 23 },
    { dia: "2026-11-09", pacotes: 27 },
    { dia: "2026-11-10", pacotes: 12 },
  ];

  it("5 dias com embalagem + hoje: 144, média 28,8 e hoje 42%", () => {
    const r = pacotesPorDia(exemplo, "2026-11-10");
    expect(r.dias.map((d) => d.pacotes)).toEqual([36, 33, 25, 23, 27, 12]);
    expect(r.dias.at(-1)?.hoje).toBe(true);
    expect(r.total).toBe(144);
    expect(r.media).toBeCloseTo(28.8);
    expect(Math.round(r.pctHoje ?? 0)).toBe(42);
  });

  it("dias sem embalagem não entram; só os 5 mais novos; sem nada = sem média", () => {
    const r = pacotesPorDia([{ dia: "2026-11-01", pacotes: 50 }, { dia: "2026-11-02", pacotes: 0 }, ...exemplo], "2026-11-10");
    expect(r.dias).toHaveLength(6);
    expect(r.dias[0].dia).toBe("2026-11-03");
    const vazio = pacotesPorDia([], "2026-11-10");
    expect(vazio).toMatchObject({ total: 0, media: null, hoje: 0, pctHoje: null });
    expect(vazio.dias).toEqual([{ dia: "2026-11-10", pacotes: 0, hoje: true }]);
  });
});
