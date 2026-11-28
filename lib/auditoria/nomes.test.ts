import { describe, expect, it } from "vitest";

import { ACOES } from "./acoes";
import {
  acoesDoGrupo,
  camposDe,
  GRUPOS,
  grupoDaAcao,
  NOME_DA_ACAO,
  textoDaAcao,
  textoDoValor,
} from "./nomes";

describe("nomes das ações", () => {
  it("toda ação da lista fechada tem texto e grupo", () => {
    for (const acao of ACOES) {
      expect(NOME_DA_ACAO[acao].texto.length).toBeGreaterThan(0);
      expect(GRUPOS).toContain(NOME_DA_ACAO[acao].grupo);
    }
  });

  it("os grupos somados cobrem todas as ações, cada uma uma vez", () => {
    const todas = GRUPOS.flatMap((grupo) => acoesDoGrupo(grupo));
    expect(todas.length).toBe(ACOES.length);
    expect(new Set(todas)).toEqual(new Set(ACOES));
    for (const grupo of GRUPOS) expect(acoesDoGrupo(grupo).length).toBeGreaterThan(0);
  });

  it("traduz e devolve o nome desconhecido como está", () => {
    expect(textoDaAcao("tablet.criado")).toBe("Tablet criado");
    expect(textoDaAcao("jornada.fechada")).toBe("Dia fechado");
    expect(textoDaAcao("coisa.nova")).toBe("coisa.nova");
    expect(grupoDaAcao("login.sucesso")).toBe("acesso");
    expect(grupoDaAcao("coisa.nova")).toBeNull();
  });

  it("escreve os valores do antes e do depois", () => {
    expect(textoDoValor("setor_id", "tes")).toBe("Teste & Embalagem");
    expect(textoDoValor("papel", "admin")).toBe("Administração");
    expect(textoDoValor("ativo", false)).toBe("Desativado");
    expect(textoDoValor("motivo", "senha_incorreta")).toBe("Senha incorreta");
    expect(textoDoValor("nome", null)).toBe("—");
    expect(camposDe({ nome: "Tablet 2", setor_id: "inj" })).toEqual([
      { campo: "nome", nome: "Nome", valor: "Tablet 2" },
      { campo: "setor_id", nome: "Setor", valor: "Injetora" },
    ]);
    expect(camposDe(null)).toEqual([]);
  });
});
