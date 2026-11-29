// Textos dos históricos com os dados de exemplo do protótipo: o que a tela mostra (SCRUM-63; Montagem e Teste
// em SCRUM-64 e SCRUM-65 acrescentam aqui).
import { describe, expect, it } from "vitest";

import { histInjetora } from "@/lib/exemplos/historico";

import { detalheDaInjetora, linhaDaInjetora, resumoDaInjetora } from "./VistaHistInjetora";

const valores = (cartoes: { rotulo: string; valor: string; nota: string }[]) =>
  Object.fromEntries(cartoes.map((c) => [c.rotulo, [c.valor, c.nota]]));

describe("Histórico da Injetora (SCRUM-63)", () => {
  const h = histInjetora.padrao.historico!;

  it("resumo de 7 dias · Todas e a linha de 09/11 (CA1)", () => {
    expect(valores(resumoDaInjetora(h))).toEqual({
      Dias: ["5", "registros fechados"],
      "Placas boas": ["1.346", "média 269 · meta 270"],
      Perdidas: ["40", "eficiência 97,1%"],
      Ciclos: ["2.762", "placa = 2 ciclos"],
      Área: ["2.032,5 m²", "placas boas × m²"],
      "T. produtivo": ["51h36", "média 10h19/dia"],
      "T. parado": ["1h00", "pausas registradas"],
    });
    const { meio, metricas } = linhaDaInjetora(h.dias[0]);
    expect(meio.titulo).toBe("276 placas boas · 564 ciclos");
    expect(meio.horario).toEqual({ texto: "07:09 → 17:51 · 10h34 produtivas", tom: "acao" });
    expect(meio.meta).toMatchObject({ texto: "+6 acima da meta de 270", batida: true, pctBarra: 100 });
    expect(meio.chips.map((c) => c.texto)).toEqual(["2 m · 1 m²", "3 m · 1,5 m²", "Tablet Injetora"]);
    expect(metricas.map((m) => [m.rotulo, m.valor])).toEqual([
      ["Perdidas", "6"],
      ["Eficiência", "97,9%"],
      ["Área", "400 m²"],
      ["Parado", "7min"],
    ]);
  });

  it("dia aberto: 8 quadros do dia e um cartão por medida (CA2)", () => {
    const { quadros, porMedida } = detalheDaInjetora(h.dias[0]);
    expect(quadros.map((q) => [q.rotulo, q.valor])).toEqual([
      ["Placas boas", "276"],
      ["Perdidas", "6"],
      ["Ciclos totais", "564"],
      ["Área", "400 m²"],
      ["T. produtivo", "10h34"],
      ["T. parado", "7min"],
      ["Início", "07:09"],
      ["Término", "17:51"],
    ]);
    expect(porMedida).toEqual([
      { medida: 2, nome: "2 m · 1 m²", linha: "3 perdidas · 62 ciclos · 28 m²", boas: "28" },
      { medida: 3, nome: "3 m · 1,5 m²", linha: "3 perdidas · 502 ciclos · 372 m²", boas: "248" },
    ]);
  });

  it("3 m: produção só de 3 m e '—' nos tempos; meta e Parado do dia todo (CA3)", () => {
    const m = histInjetora["medida-3m"].historico!;
    const r = valores(resumoDaInjetora(m));
    expect(r["Placas boas"]).toEqual(["1.263", "em 3 m"]);
    expect(r["T. produtivo"]).toEqual(["—", "tempo é do dia todo"]);
    expect(r["T. parado"]).toEqual(["—", "tempo é do dia todo"]);
    const { meio, metricas } = linhaDaInjetora(m.dias[0]);
    expect(meio.titulo).toBe("248 placas boas · 502 ciclos");
    expect(meio.meta.texto).toBe("+6 acima da meta de 270");
    expect(metricas.map((x) => x.valor)).toEqual(["3", "98,8%", "372 m²", "7min"]);
    expect(histInjetora["medida-sem-dia"].historico!.dias).toEqual([]);
  });

  it("hoje primeiro, em andamento, com 'faltam' (CA6)", () => {
    const d = histInjetora.hoje.historico!.dias[0];
    const { meio } = linhaDaInjetora(d);
    expect(meio.horario.texto).toBe("07:05 → em andamento · 2h50");
    expect(meio.meta.texto).toBe("faltam 190 para a meta de 270");
  });
});
