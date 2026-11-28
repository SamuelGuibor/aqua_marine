import { describe, expect, it } from "vitest";
import { acessoAoSetor, destinoDoProxy } from "./destino";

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

describe("fábrica (SCRUM-45)", () => {
  it("/fabrica abre com sessão ou com tablet; sem nenhum dos dois vai para /entrar (CA1)", () => {
    for (const caminho of ["/fabrica", "/fabrica/injetora", "/fabrica/montagem/historico"]) {
      expect(destinoDoProxy(caminho, sem)).toBe("/entrar");
      expect(destinoDoProxy(caminho, { ...sem, temTablet: true })).toBeNull();
      expect(destinoDoProxy(caminho, rh)).toBeNull();
    }
    expect(destinoDoProxy("/fabricante", sem)).toBeNull();
  });

  const rota = (s: string) => `/fabrica/${s}`;
  const tabletInj = { setorId: "inj", modo: "setor" as const };

  it("tablet do setor registra; em outro setor vai para o dele, mesmo com sessão (CA1)", () => {
    expect(acessoAoSetor("inj", { tablet: tabletInj, temSessao: false }, rota)).toEqual({ modo: "registrar" });
    expect(acessoAoSetor("mon", { tablet: tabletInj, temSessao: false }, rota)).toEqual({
      modo: "redirecionar",
      destino: "/fabrica/inj",
    });
    expect(acessoAoSetor("mon", { tablet: tabletInj, temSessao: true }, rota)).toMatchObject({ modo: "redirecionar" });
  });

  it("sessão sem tablet, ou tablet da TV, só lê; nenhum dos dois vai para /entrar (CA2)", () => {
    for (const setor of ["inj", "mon", "tes"]) {
      expect(acessoAoSetor(setor, { tablet: null, temSessao: true }, rota)).toEqual({ modo: "leitura" });
      expect(acessoAoSetor(setor, { tablet: { setorId: null, modo: "tv" }, temSessao: false }, rota)).toEqual({
        modo: "leitura",
      });
      expect(acessoAoSetor(setor, { tablet: null, temSessao: false }, rota)).toEqual({
        modo: "redirecionar",
        destino: "/entrar",
      });
    }
  });
});
