import { describe, expect, it } from "vitest";

import { temBotaoEmMesa } from "./useSetorAoVivo";

describe("Montagem com botão ESP32 não recua o polling (SCRUM-88 CA8)", () => {
  const mesa = (temBotao: boolean) => ({ temBotao }) as never;

  it("basta uma mesa com botão ativo", () => {
    expect(temBotaoEmMesa({ mesas: [mesa(false), mesa(true)] })).toBe(true);
    expect(temBotaoEmMesa({ mesas: [mesa(false)] })).toBe(false);
    expect(temBotaoEmMesa({ mesas: [] })).toBe(false);
    // Injetora e Teste não têm mesas.
    expect(temBotaoEmMesa({ mesas: null })).toBe(false);
  });
});
