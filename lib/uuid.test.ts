import { describe, expect, it } from "vitest";

import { novoUuid } from "./uuid";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("novoUuid", () => {
  it("usa crypto.randomUUID quando existe", () => {
    expect(novoUuid({ randomUUID: () => "x", getRandomValues: (a: Uint8Array) => a })).toBe("x");
  });

  it("sem randomUUID (página fora de contexto seguro): v4 aleatório, nunca o mesmo", () => {
    const semRandomUUID = { getRandomValues: (a: Uint8Array<ArrayBuffer>) => globalThis.crypto.getRandomValues(a) };
    const ids = Array.from({ length: 50 }, () => novoUuid(semRandomUUID));
    for (const id of ids) expect(id).toMatch(V4);
    expect(new Set(ids).size).toBe(50);
    expect(ids).not.toContain("00000000-0000-4000-8000-000000000000");
  });
});
