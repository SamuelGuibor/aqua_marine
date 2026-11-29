// Contas da tela RH · Agora (SCRUM-67) com os dados do protótipo (lib/exemplos/rh-agora.ts).
import { describe, expect, it } from "vitest";

import {
  AGORA_EXEMPLO,
  agoraDeExemplo,
  agoraMetaBatida,
  agoraMetasDiferentes,
  agoraSemProducao,
} from "@/lib/exemplos/rh-agora";

import {
  estadoDoSetorRH,
  etapasDoAgora,
  legendaDaMeta,
  lerFiltroMedida,
  medidaDoEstoque,
  numerosDeHoje,
  opcoesDeMedida,
} from "./contas";

const AGORA = new Date(AGORA_EXEMPLO).getTime();
const resumo = (e: ReturnType<typeof etapasDoAgora>[number]) => ({
  valor: e.valor,
  meta: e.meta,
  pct: e.pct,
  estado: e.estado.texto,
  chips: e.chips.map((c) => `${c.rotulo} ${c.valor}`),
  vazio: e.chipVazio,
});

describe("Produção hoje (SCRUM-67 CA1)", () => {
  it("as três etapas do protótipo: 76 (28%), 161 (60%), 120 (44%), com chips e estados", () => {
    const [inj, mon, tes] = etapasDoAgora(agoraDeExemplo(), null, AGORA);
    expect(resumo(inj)).toEqual({ valor: 76, meta: 270, pct: 28, estado: "Rodando", chips: ["3 m 76"], vazio: null });
    expect(resumo(mon)).toEqual({ valor: 161, meta: 270, pct: 60, estado: "Rodando", chips: ["2 m 44", "3 m 117"], vazio: null });
    expect(resumo(tes)).toEqual({
      valor: 120,
      meta: 270,
      pct: 44,
      estado: "Pausado · café · 4 min",
      chips: ["3 m 120", "pacotes 12"],
      vazio: null,
    });
    expect(tes.teste).toMatchObject({ testadas: 139, embaladas: 120, reprovadas: 19, aprovacao: "86,3%" });
    expect(inj.teste).toBeNull();
  });

  it("aria-label completo de cada cartão (CA7)", () => {
    const [inj, , tes] = etapasDoAgora(agoraDeExemplo(), null, AGORA);
    expect(inj.rotulo).toBe("Injetora: 76 placas boas de 270, 28% da meta do dia. Rodando. Ver Injetora.");
    expect(tes.rotulo).toBe(
      "Teste e Embalagem: 120 placas embaladas de 270, 44% da meta do dia, 12 pacotes; 139 testadas, 86,3% aprovadas. Pausado · café · 4 min. Ver Teste e Embalagem.",
    );
  });

  it("os minutos da pausa andam com a hora (CA4)", () => {
    const tes = agoraDeExemplo().setores[2];
    expect(estadoDoSetorRH(tes, AGORA + 3 * 60_000).texto).toBe("Pausado · café · 7 min");
  });

  it("acima da meta o % é o real (CA6)", () => {
    const [inj] = etapasDoAgora(agoraMetaBatida(), null, AGORA);
    expect(inj.pct).toBe(112);
    expect(inj.rotulo).toContain("112% da meta do dia");
  });

  it("parado sem motivo e sem produção (CA4)", () => {
    const [, mon] = etapasDoAgora(agoraMetaBatida(), null, AGORA);
    expect(mon.estado).toEqual({ texto: "Parado há 12 min · sem motivo", tom: "atencao", alerta: true });
    const vazias = etapasDoAgora(agoraSemProducao(), null, AGORA);
    for (const e of vazias) {
      expect(resumo(e)).toMatchObject({ valor: 0, pct: 0, estado: "Sem produção hoje", chips: [], vazio: "sem produção" });
      expect(e.teste).toBeNull();
    }
  });

  it("legenda: com metas iguais o número; com metas diferentes, só o texto", () => {
    expect(legendaDaMeta(agoraDeExemplo())).toBe("% da meta · 270 por dia");
    expect(legendaDaMeta(agoraMetasDiferentes())).toBe("% da meta do dia");
  });
});

describe("Números de hoje (SCRUM-67 CA1)", () => {
  it("Área 513,5 m², Eficiência 96,2%, Aprovação 86,3%, Estoque 3 m 384 pacotes", () => {
    const n = numerosDeHoje(agoraDeExemplo(), null);
    expect(n.map((x) => [x.rotulo, x.valor, x.unidade, x.nota])).toEqual([
      ["Área hoje", "513,5", "m²", "3 setores somados"],
      ["Eficiência injetora", "96,2%", "", "76 boas · 3 perdas"],
      ["Aprovação no teste", "86,3%", "", "120 de 139"],
      ["Estoque 3 m", "384", "pacotes", "3.840 placas"],
    ]);
  });

  it("sem produção: 0 m², — sem placas, — sem testes; o estoque continua", () => {
    const n = numerosDeHoje(agoraSemProducao(), null);
    expect(n.map((x) => [x.valor, x.nota])).toEqual([
      ["0", "3 setores somados"],
      ["—", "sem placas"],
      ["—", "sem testes"],
      ["384", "3.840 placas"],
    ]);
  });
});

describe("Filtro de medida (SCRUM-67 CA5)", () => {
  it("2 m: só a Montagem tem; Injetora e Teste com 0 e chip 'sem 2 m'; Estoque 2 m sem dados", () => {
    const dados = agoraDeExemplo();
    const [inj, mon, tes] = etapasDoAgora(dados, 2, AGORA);
    expect(resumo(inj)).toMatchObject({ valor: 0, pct: 0, chips: [], vazio: "sem 2 m" });
    expect(resumo(mon)).toMatchObject({ valor: 44, pct: 16, chips: ["2 m 44"], vazio: null });
    expect(resumo(tes)).toMatchObject({ valor: 0, chips: [], vazio: "sem 2 m" });
    expect(tes.teste).toBeNull();
    const n = numerosDeHoje(dados, 2);
    expect(n.map((x) => [x.rotulo, x.valor, x.nota])).toEqual([
      ["Área hoje", "44", "3 setores somados"],
      ["Eficiência injetora", "—", "sem placas"],
      ["Aprovação no teste", "—", "sem testes"],
      ["Estoque 2 m", "—", "sem dados"],
    ]);
  });

  it("3 m: a meta do anel continua a do setor (270)", () => {
    const [, mon] = etapasDoAgora(agoraDeExemplo(), 3, AGORA);
    expect(resumo(mon)).toMatchObject({ valor: 117, meta: 270, pct: 43, chips: ["3 m 117"] });
  });

  it("?medida= só aceita medida do cadastro; opções com nome longo", () => {
    const dados = agoraDeExemplo();
    expect(lerFiltroMedida("2", dados.detalhe)).toBe(2);
    expect(lerFiltroMedida("7", dados.detalhe)).toBeNull();
    expect(lerFiltroMedida(null, dados.detalhe)).toBeNull();
    expect(opcoesDeMedida(dados.detalhe).map((o) => `${o.texto}|${o.longo}`)).toEqual([
      "Todas|Todas as medidas",
      "2 m|2 m · 1 m²",
      "3 m|3 m · 1,5 m²",
      "4 m|4 m · 2 m²",
      "5 m|5 m · 2,5 m²",
    ]);
  });

  it("estoque com Todas: a medida do lote aberto no Teste; sem lote, 3 m", () => {
    const dados = agoraDeExemplo();
    expect(medidaDoEstoque({ ...dados.detalhe, lotes: { inj: null, tes: 3 } }, null)).toBe(4);
    expect(medidaDoEstoque({ ...dados.detalhe, lotes: { inj: null, tes: null } }, null)).toBe(3);
    expect(medidaDoEstoque(dados.detalhe, 5)).toBe(5);
  });
});
