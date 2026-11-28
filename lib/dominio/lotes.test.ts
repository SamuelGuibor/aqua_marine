import { describe, expect, it } from "vitest";

import { itemFila } from "../validacao/sync";
import {
  contaDoToque,
  dentroDaJanela,
  desvioDoRelogio,
  horaCorrigida,
  horaDeFechar,
  motivoAoFecharLote,
  placasDoPacoteValidas,
  tipoDoSetor,
} from "./lotes";

describe("conta do toque", () => {
  it("Injetora: boa de 2 ciclos, boa de 1, vazio e perda", () => {
    expect(contaDoToque("inj_boa2", 1)).toEqual({ placas: 1, ciclos: 2 });
    expect(contaDoToque("inj_boa2", -1)).toEqual({ placas: -1, ciclos: -2 });
    expect(contaDoToque("inj_boa1", 1)).toEqual({ placas: 1, ciclos: 1 });
    expect(contaDoToque("inj_vazio", 1)).toEqual({ placas: 0, ciclos: 1 });
    expect(contaDoToque("inj_perda_can_total", 1)).toEqual({ placas: 0, ciclos: 1 });
  });

  it("Montagem conta a placa; Teste conta quantidade × placas do pacote; defeito não conta", () => {
    expect(contaDoToque("mon_placa", -1)).toEqual({ placas: -1, ciclos: 0 });
    expect(contaDoToque("tes_pacote", 1, 10)).toEqual({ placas: 10, ciclos: 0 });
    expect(contaDoToque("tes_pacote", -1, 8)).toEqual({ placas: -8, ciclos: 0 });
    expect(contaDoToque("tes_defeito_caninho", 1)).toEqual({ placas: 0, ciclos: 0 });
  });

  it("o tipo é do setor", () => {
    expect(tipoDoSetor("inj", "inj_vazio")).toBe(true);
    expect(tipoDoSetor("inj", "mon_placa")).toBe(false);
    expect(tipoDoSetor("mon", "mon_placa")).toBe(true);
    expect(tipoDoSetor("tes", "tes_defeito_cabecote")).toBe(true);
    expect(tipoDoSetor("tes", "inj_boa2")).toBe(false);
  });

  it("placas do pacote: 1 a 30 e dentro dos limites do setor", () => {
    expect(placasDoPacoteValidas(10)).toBe(true);
    expect(placasDoPacoteValidas(undefined)).toBe(false);
    expect(placasDoPacoteValidas(0)).toBe(false);
    expect(placasDoPacoteValidas(31)).toBe(false);
    expect(placasDoPacoteValidas(5, { min: 8, max: 12 })).toBe(false);
  });
});

describe("relógio do aparelho", () => {
  const agora = new Date("2026-11-27T18:36:00Z");
  it("até 2 min de diferença não corrige; acima corrige com o desvio", () => {
    expect(desvioDoRelogio(new Date(agora.getTime() - 119_000), agora)).toBeNull();
    expect(desvioDoRelogio(new Date(agora.getTime() - 600_000), agora)).toBe(600_000);
    expect(desvioDoRelogio(new Date(agora.getTime() + 180_000), agora)).toBe(-180_000);
  });
  it("hora corrigida nunca passa do agora do servidor", () => {
    const em = new Date(agora.getTime() - 605_000);
    expect(horaCorrigida(em, 600_000, agora)).toEqual(new Date(agora.getTime() - 5_000));
    expect(horaCorrigida(new Date(agora.getTime() + 60_000), null, agora)).toEqual(agora);
  });
});

describe("fechamento do lote", () => {
  const abertoEm = new Date("2026-11-27T10:00:00Z");
  it("troca de medida ou manual", () => {
    expect(motivoAoFecharLote(2, 3)).toBe("troca_medida");
    expect(motivoAoFecharLote(2, 2)).toBe("manual");
  });
  it("não fecha antes de abrir e a janela inclui as pontas", () => {
    expect(horaDeFechar(abertoEm, new Date("2026-11-27T09:00:00Z"))).toEqual(abertoEm);
    const fechadoEm = new Date("2026-11-27T12:00:00Z");
    expect(dentroDaJanela(abertoEm, { abertoEm, fechadoEm })).toBe(true);
    expect(dentroDaJanela(fechadoEm, { abertoEm, fechadoEm })).toBe(true);
    expect(dentroDaJanela(new Date("2026-11-27T12:00:01Z"), { abertoEm, fechadoEm })).toBe(false);
  });
});

describe("formato do item (síntese §5.2)", () => {
  const base = { id: "0192d8a1-0000-7000-8000-000000000001", seq: 1, setor: "inj", ocorridoEm: "2026-11-27T15:36:00-03:00" };
  it("aceita registro, desfazer, lote.fechar e jornada.fechar", () => {
    expect(
      itemFila.safeParse({
        ...base,
        tipo: "registro",
        dados: { registroId: base.id, tipoRegistro: "inj_boa2", quantidade: 1, natureza: "toque", medidaId: 2 },
      }).success,
    ).toBe(true);
    expect(itemFila.safeParse({ ...base, tipo: "jornada.fechar", dados: { dia: "2026-11-27" } }).data).toMatchObject({
      dados: { confirmouZero: false },
    });
  });
  it("recusa quantidade fora de ±1, tipo desconhecido e hora inválida", () => {
    const dados = { registroId: base.id, tipoRegistro: "inj_boa2", natureza: "toque", medidaId: 2 };
    expect(itemFila.safeParse({ ...base, tipo: "registro", dados: { ...dados, quantidade: 2 } }).success).toBe(false);
    expect(itemFila.safeParse({ ...base, tipo: "pausa.iniciar", dados: {} }).success).toBe(false);
    expect(
      itemFila.safeParse({ ...base, ocorridoEm: "ontem", tipo: "registro", dados: { ...dados, quantidade: 1 } }).success,
    ).toBe(false);
  });
});
