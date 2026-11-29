import { describe, expect, it } from "vitest";

import { lotePulsos, pulso, PULSOS_POR_CHAMADA } from "../../lib/validacao/pulsos";
import { emLotes, lerArgumentos, montarPulsos } from "./protocolo.mjs";

describe("simulador de botão (SCRUM-91)", () => {
  it("monta o corpo que o sistema aceita, com o atraso calculado na hora do envio", () => {
    const corpo = montarPulsos(4_000_000_001, [{ seq: 1, em: 1_000 }, { seq: 2, em: 1_900.4, anterior: 1_000 }], 2_500);
    expect(corpo).toEqual([
      { boot_id: 4_000_000_001, seq: 1, atraso_ms: 1_500 },
      { boot_id: 4_000_000_001, seq: 2, atraso_ms: 600, desde_anterior_ms: 900 },
    ]);
    expect(lotePulsos.safeParse(corpo).success).toBe(true);
    for (const item of corpo) expect(pulso.safeParse(item).success).toBe(true);
  });

  it("o corpo escrito pelo firmware (protocolo.h) passa na validação do sistema", () => {
    const doFirmware =
      '[{"boot_id":4000000001,"seq":1,"atraso_ms":1500},{"boot_id":4000000001,"seq":2,"atraso_ms":600,"desde_anterior_ms":900}]';
    const lido = lotePulsos.parse(JSON.parse(doFirmware));
    expect(lido.map((item) => pulso.parse(item))).toHaveLength(2);
  });

  it("manda de 25 em 25, dentro do limite da rota", () => {
    const lotes = emLotes(Array.from({ length: 60 }, (_, i) => i));
    expect(lotes.map((l) => l.length)).toEqual([25, 25, 10]);
    expect(25).toBeLessThanOrEqual(PULSOS_POR_CHAMADA);
  });

  it("lê as opções e recusa o que não serve; apertos só com --confirmar explícito", () => {
    expect(lerArgumentos([])).toMatchObject({ url: "http://localhost:3000", apertos: 0, confirmar: false });
    expect(lerArgumentos(["--url", "https://x.vercel.app/", "--apertos", "10", "--sem-rede", "--confirmar"])).toMatchObject({
      url: "https://x.vercel.app",
      apertos: 10,
      semRede: true,
      confirmar: true,
    });
    for (const ruim of [["--apertos", "0"], ["--apertos", "501"], ["--apertos"], ["--url", "x.app"], ["--token", "abc"]]) {
      expect(() => lerArgumentos(ruim)).toThrow();
    }
  });
});
