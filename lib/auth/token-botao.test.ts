import { describe, expect, it } from "vitest";

import { conferirTokenDoBotao, gerarTokenDoBotao, segredoDosPulsos } from "./token-botao";

const SEGREDO = "segredo-so-de-teste-com-mais-de-32-caracteres";
const ID = "3f0c8a51-6d2e-4b7a-9c1f-0a5e7d93b214";

describe("token do botão", () => {
  it("é <id>.<versao>.<HMAC> e confere de volta", () => {
    const token = gerarTokenDoBotao(ID, 3, SEGREDO);
    expect(token).toMatch(new RegExp(`^${ID}\.3\.[A-Za-z0-9_-]{43}$`));
    expect(conferirTokenDoBotao(token, SEGREDO)).toEqual({ botaoId: ID, versao: 3 });
    // Derivado do cadastro: o mesmo botão e a mesma versão dão o mesmo token.
    expect(gerarTokenDoBotao(ID, 3, SEGREDO)).toBe(token);
  });

  it("recusa assinatura, versão ou id adulterados, outro segredo e formato errado", () => {
    const token = gerarTokenDoBotao(ID, 1, SEGREDO);
    const [id, , assinatura] = token.split(".");
    for (const ruim of [
      `${id}.2.${assinatura}`,
      `${id.replace("3f", "4f")}.1.${assinatura}`,
      `${id}.1.${assinatura.slice(0, -1)}${assinatura.endsWith("A") ? "B" : "A"}`,
      `${id}.1.${assinatura}x`,
      `${id}.0.${assinatura}`,
      `${id}.1`,
      "",
      null,
      undefined,
    ]) {
      expect(conferirTokenDoBotao(ruim, SEGREDO)).toBeNull();
    }
    expect(conferirTokenDoBotao(token, `${SEGREDO}!`)).toBeNull();
  });

  it("segredo ausente ou com menos de 32 caracteres não vale", () => {
    expect(segredoDosPulsos({})).toBeNull();
    expect(segredoDosPulsos({ ESP32_PULSO_SEGREDO: "" })).toBeNull();
    expect(segredoDosPulsos({ ESP32_PULSO_SEGREDO: "a".repeat(31) })).toBeNull();
    expect(segredoDosPulsos({ ESP32_PULSO_SEGREDO: ` ${"a".repeat(32)} ` })).toBe("a".repeat(32));
  });
});
