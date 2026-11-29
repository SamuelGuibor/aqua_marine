import { describe, expect, it } from "vitest";

import { comParametros, contarFiltros, lerLista, lerParametro, textoDaLista } from "./parametros";

describe("parâmetros de URL", () => {
  it("lê de URLSearchParams e do objeto da página", () => {
    expect(lerParametro(new URLSearchParams("painel=metas"), "painel")).toBe("metas");
    expect(lerParametro({ painel: ["a", "b"] }, "painel")).toBe("a");
    expect(lerParametro({}, "painel")).toBeNull();
  });

  it("lista separada por vírgula, sem vazios", () => {
    expect(lerLista(new URLSearchParams("setor=inj,,mon"), "setor")).toEqual(["inj", "mon"]);
    expect(lerLista(new URLSearchParams(""), "setor")).toEqual([]);
    expect(textoDaLista(["inj", "inj", "mon"])).toBe("inj,mon");
    expect(textoDaLista([])).toBeNull();
  });

  it("troca e tira parâmetros mantendo os outros", () => {
    expect(comParametros("a=1&painel=metas", { painel: null })).toBe("?a=1");
    expect(comParametros("a=1", { painel: "metas" })).toBe("?a=1&painel=metas");
    expect(comParametros("painel=x", { painel: null })).toBe("");
  });

  it("conta os filtros ativos", () => {
    expect(contarFiltros(new URLSearchParams("setor=inj,mon&medida=3&painel=x"), ["setor", "medida"])).toBe(3);
  });
});
