import { describe, expect, it } from "vitest";

import {
  conferirCancelamento,
  conferirExpedicao,
  conferirPedidos,
  estadoDaOP,
  lerNumeroDaOP,
  numeroDaOP,
  opCasaComBusca,
  progressoDaOP,
} from "./ordens";

describe("estado da OP (SCRUM-58 CA7)", () => {
  it("aberta → em produção → concluída pelos atendidos (reservados + expedidos)", () => {
    expect(estadoDaOP({ pedidos: 10, reservados: 0, expedidos: 0 })).toBe("aberta");
    expect(estadoDaOP({ pedidos: 10, reservados: 4, expedidos: 0 })).toBe("em_producao");
    expect(estadoDaOP({ pedidos: 10, reservados: 10, expedidos: 0 })).toBe("concluida");
    // Expedição parcial não muda o estado: os atendidos continuam os mesmos.
    expect(estadoDaOP({ pedidos: 10, reservados: 6, expedidos: 4 })).toBe("concluida");
    expect(estadoDaOP({ pedidos: 10, reservados: 2, expedidos: 4 })).toBe("em_producao");
    expect(estadoDaOP({ pedidos: 10, reservados: 10, expedidos: 0, cancelada: true })).toBe("cancelada");
  });

  it("número exibido e lido", () => {
    expect(numeroDaOP(15)).toBe("OP-00015");
    expect(lerNumeroDaOP("OP-00015")).toBe(15);
    expect(lerNumeroDaOP("op-15")).toBe(15);
    expect(lerNumeroDaOP("abc")).toBeNull();
    expect(lerNumeroDaOP("OP-00000")).toBeNull();
  });

  it("progresso e busca por número ou cliente", () => {
    expect(progressoDaOP({ pedidos: 100, reservados: 100, expedidos: 0 })).toBe(100);
    expect(progressoDaOP({ pedidos: 3, reservados: 1, expedidos: 0 })).toBe(33);
    expect(opCasaComBusca({ numero: 15, cliente: null }, "0001")).toBe(true);
    expect(opCasaComBusca({ numero: 15, cliente: "Casa Azul" }, "azu")).toBe(true);
    expect(opCasaComBusca({ numero: 15, cliente: "Casa Azul" }, "verde")).toBe(false);
  });
});

describe("validações de edição, cancelamento e expedição parcial (SCRUM-58 CA5, CA7)", () => {
  it("pedidos ≥ 1 e ≥ expedidos", () => {
    expect(conferirPedidos(0, 0)).toBe("pacotes_invalidos");
    expect(conferirPedidos(2.5, 0)).toBe("pacotes_invalidos");
    expect(conferirPedidos(3, 4)).toBe("abaixo_do_expedido");
    expect(conferirPedidos(4, 4)).toBeNull();
  });

  it("cancelar só sem expedição", () => {
    expect(conferirCancelamento({ estado: "concluida", expedidos: 0 })).toBeNull();
    expect(conferirCancelamento({ estado: "concluida", expedidos: 1 })).toBe("com_expedicao");
    expect(conferirCancelamento({ estado: "cancelada", expedidos: 0 })).toBe("ja_cancelada");
  });

  it("expedir só o reservado, em parte, sem data futura", () => {
    const opRes = { estado: "concluida" as const, reservados: 10 };
    expect(conferirExpedicao(opRes, 4, "2026-11-10", "2026-11-10")).toBeNull();
    expect(conferirExpedicao(opRes, 11, "2026-11-10", "2026-11-10")).toBe("acima_do_reservado");
    expect(conferirExpedicao(opRes, 0, "2026-11-10", "2026-11-10")).toBe("pacotes_invalidos");
    expect(conferirExpedicao(opRes, 1, "2026-11-11", "2026-11-10")).toBe("data_invalida");
  });
});
