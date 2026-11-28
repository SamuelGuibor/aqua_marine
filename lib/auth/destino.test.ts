import { describe, expect, it } from "vitest";
import { destinoDoProxy } from "./destino";

const sem = { temSessao: false, temTablet: false };
const rh = { temSessao: true, papel: "rh", temTablet: false };
const admin = { temSessao: true, papel: "admin", temTablet: false };

describe("destinoDoProxy", () => {
  it("raiz: tablet segue para a página; sessão vai para /area; nada vai para /entrar", () => {
    expect(destinoDoProxy("/", { ...sem, temTablet: true })).toBeNull();
    expect(destinoDoProxy("/", rh)).toBe("/area");
    expect(destinoDoProxy("/", sem)).toBe("/entrar");
  });

  it("/entrar com sessão vai para /area", () => {
    expect(destinoDoProxy("/entrar", rh)).toBe("/area");
    expect(destinoDoProxy("/entrar", sem)).toBeNull();
  });

  it("sem sessão, as protegidas vão para /entrar (SCRUM-34 CA2)", () => {
    for (const caminho of ["/area", "/rh/agora", "/admin/tablets", "/admin", "/configurar-tablet"]) {
      expect(destinoDoProxy(caminho, sem)).toBe("/entrar");
    }
  });

  it("rh no Admin vai para /area antes de qualquer casca (SCRUM-34 CA2, SCRUM-41 CA1, SCRUM-43 CA1)", () => {
    for (const caminho of ["/admin", "/admin/tablets", "/admin/usuarios", "/admin/registro-de-acoes"]) {
      expect(destinoDoProxy(caminho, rh)).toBe("/area");
      expect(destinoDoProxy(caminho, admin)).toBeNull();
    }
    expect(destinoDoProxy("/admin/tablets", { temSessao: true, temTablet: false })).toBe("/area");
  });

  it("rh segue nas telas dele; caminho parecido não é confundido com /admin", () => {
    expect(destinoDoProxy("/area", rh)).toBeNull();
    expect(destinoDoProxy("/rh/agora", rh)).toBeNull();
    expect(destinoDoProxy("/configurar-tablet", rh)).toBeNull();
    expect(destinoDoProxy("/administrar", rh)).toBeNull();
  });
});
