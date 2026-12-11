import { describe, expect, it } from "vitest";

import { dataHoraDoRodape, rodapeDoPdf } from "./rodape";

describe("rodapé do relatório", () => {
  it("usa o fuso da fábrica, mesmo com a máquina em UTC", () => {
    expect(dataHoraDoRodape(new Date("2026-11-10T12:49:00Z"))).toBe("10/11/2026 às 09:49");
  });

  it("vira o dia no fuso da fábrica, não no UTC", () => {
    expect(dataHoraDoRodape(new Date("2026-11-11T01:30:00Z"))).toBe("10/11/2026 às 22:30");
  });

  it("o rodapé do PDF não leva a numeração (o Chromium acrescenta)", () => {
    expect(rodapeDoPdf(new Date("2026-11-10T12:49:00Z"))).toBe("Gerado em 10/11/2026 às 09:49");
  });
});
