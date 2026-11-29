// Casca dos históricos (SCRUM-65 CA4): trocar de período limpa a busca. A troca vai por `<Link>` e o React mantém o
// componente montado; o que zera a busca digitada é a chave com o período, que remonta o miolo (estado novo, vindo de
// `?busca=`, que o link do período não leva). Trocar a medida mantém a chave (e a busca, que segue no link).
import { isValidElement } from "react";
import { describe, expect, it } from "vitest";

import { HistoricoSetor, type HistoricoSetorProps } from "./HistoricoSetor";

const base: HistoricoSetorProps = {
  setor: "tes",
  caminho: "/fabrica/teste-embalagem/historico",
  hrefVoltar: "/fabrica/teste-embalagem",
  rotuloVoltar: "Teste & Embalagem",
  titulo: "Últimos 30 dias",
  periodo: "30d",
  medida: null,
  medidas: [2, 3],
  arquivo: "historico-teste_30d_todas.csv",
  hrefCsv: "/api/historico/tes/csv?periodo=30d",
  estado: "pronto",
  resumo: [],
  dias: [],
  textoVazio: "Nenhum dia",
  busca: { ativa: true, inicial: "sex" },
};

const chave = (p: HistoricoSetorProps) => {
  const el = HistoricoSetor(p);
  expect(isValidElement(el)).toBe(true);
  return el.key;
};

describe("HistoricoSetor · busca e período (SCRUM-65 CA4)", () => {
  it("o miolo tem a chave do período: trocar de período remonta e zera a busca digitada", () => {
    expect(chave(base)).toBe("30d");
    expect(chave({ ...base, periodo: "mes", busca: { ativa: true, inicial: "" } })).toBe("mes");
    // 30 dias → 7 dias → 30 dias: cada volta é uma chave nova em relação à anterior (estado novo, sem a busca antiga).
    const sequencia = (["30d", "7d", "30d"] as const).map((periodo) => chave({ ...base, periodo }));
    expect(sequencia[0]).not.toBe(sequencia[1]);
    expect(sequencia[1]).not.toBe(sequencia[2]);
  });

  it("trocar a medida mantém a chave (a busca continua)", () => {
    expect(chave({ ...base, medida: 3 })).toBe(chave(base));
  });
});
