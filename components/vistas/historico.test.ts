// Textos dos históricos com os dados de exemplo do protótipo: o que a tela mostra (SCRUM-63; Montagem e Teste
// em SCRUM-64 e SCRUM-65 acrescentam aqui).
import { describe, expect, it } from "vitest";

import { histInjetora } from "@/lib/exemplos/historico";
import { histMontagem } from "@/lib/exemplos/hist-montagem";
import { histTeste } from "@/lib/exemplos/hist-teste";

import { casaBusca, contadorDaBusca, semanaDoDia, termosDaBusca, textoSemAchado } from "./historico";
import { detalheDaInjetora, linhaDaInjetora, resumoDaInjetora } from "./VistaHistInjetora";
import { linhaDaMontagem, notaDaMontagem, resumoDaMontagem } from "./VistaHistMontagem";
import { cartoesDoTeste, diasDoTeste, linhaDoTeste, resumoDoTeste } from "./VistaHistTeste";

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

describe("Histórico da Montagem (SCRUM-64)", () => {
  const h = histMontagem.padrao.historico!;

  it("10/11: título, meta, métricas e as operadoras (CA1)", () => {
    const { meio, metricas } = linhaDaMontagem(h.dias[0]);
    expect(meio.titulo).toBe("127 placas montadas · 3 operadoras");
    expect(meio.meta.texto).toBe("faltam 143 para a meta de 270");
    expect(meio.horario).toEqual({ texto: "07:00 → em andamento · 2h21", tom: "acao" });
    expect(metricas.map((m) => [m.rotulo, m.valor])).toEqual([
      ["Área", "175 m²"],
      ["Ritmo", "54/h"],
      ["Meta", "47%"],
    ]);
    expect(semanaDoDia(h.dias[0])).toBe("terça · hoje");
    expect(notaDaMontagem(h.dias[0])).toBe("Por operadora e medida. Toque de novo para fechar.");
  });

  it("dia fechado com zero: alerta, chip, texto e nota do RH; conta em Para revisar (CA2)", () => {
    const zero = h.dias[1];
    const { meio } = linhaDaMontagem(zero);
    expect(zero.paraRevisar).toBe(true);
    expect(meio.horario).toEqual({ texto: "— → 06:58 · fechado com zero", tom: "perda" });
    expect(meio.meta.texto).toBe("sem produção registrada");
    expect(meio.chips.map((c) => c.texto)).toEqual(["Tablet Montagem", "revisar fechamento"]);
    expect(notaDaMontagem(zero)).toBe(
      "O dia foi fechado às 06:58 sem nenhuma placa. Peça ao RH para revisar no Desempenho do RH.",
    );
    expect(valores(resumoDaMontagem(h))["Para revisar"]).toEqual(["1", "dia fechado com zero"]);
    expect(valores(resumoDaMontagem(histMontagem["sem-revisar"].historico!))["Para revisar"]).toEqual(["0", "nada pendente"]);
  });

  it("lançado pelo RH sem horário (CA3)", () => {
    const rh = h.dias[2];
    const { meio, metricas } = linhaDaMontagem(rh);
    expect(meio.horario).toEqual({ texto: "sem horário · fechado 18:00", tom: "atencao" });
    expect(meio.titulo).toBe("342 placas montadas · 3 operadoras");
    expect(meio.meta.texto).toBe("+72 acima da meta de 270");
    expect(meio.chips.map((c) => c.texto)).toEqual(["3 m · 1,5 m²", "Lançado pelo RH", "sem horário"]);
    expect(metricas[1].valor).toBe("—");
    expect(notaDaMontagem(rh)).toBe("Lançado pelo RH sem divisão por operadora nem horário.");
  });

  it("resumo: média, ritmo, destaque (CA4) e a medida 3 m (CA5)", () => {
    expect(valores(resumoDaMontagem(h))).toEqual({
      Dias: ["3", "com registro"],
      Montadas: ["469", "todas as mesas"],
      "Média/dia": ["156", "meta 270"],
      Área: ["688 m²", "placas × m²"],
      Ritmo: ["54/h", "só dias com horário"],
      Destaque: ["Helena", "52 placas em 10/11"],
      "Para revisar": ["1", "dia fechado com zero"],
    });
    const m3 = histMontagem["medida-3m"].historico!;
    expect(linhaDaMontagem(m3.dias[0]).meio.titulo).toBe("96 placas montadas · 3 operadoras");
    expect(valores(resumoDaMontagem(m3)).Montadas).toEqual(["438", "em 3 m"]);
    const vazio = valores(resumoDaMontagem(histMontagem["medida-sem-dia"].historico!));
    expect(vazio["Média/dia"][0]).toBe("—");
    expect(vazio.Destaque).toEqual(["—", "sem dados por operadora"]);
  });
});

describe("Histórico do Teste & Embalagem (SCRUM-65)", () => {
  const h = histTeste.padrao.historico!;

  it("7 dias · Todas e a linha de 09/11 (CA1)", () => {
    const r = valores(resumoDoTeste(h, "7d"));
    expect(r.Testadas).toEqual(["1.662", "embaladas + defeitos"]);
    expect(r.Embaladas).toEqual(["1.440", "144 pacotes"]);
    expect(r.Defeitos).toEqual(["222", "13,4% · pior 09/11"]);
    expect(r.Área).toEqual(["2.200 m²", "todas as medidas"]);
    expect(r["T. produtivo"]).toEqual(["40h22", "média 8h04/dia"]);
    expect(r["T. parado"]).toEqual(["3h40", "pausas registradas"]);
    const { meio, metricas } = linhaDoTeste(h.dias[0], "2026-11-09");
    expect(meio.titulo).toBe("343 testadas · 27 pacotes");
    expect(meio.horario.texto).toBe("07:14 → 16:45 · 7h37 produtivas");
    expect(meio.meta.texto).toBe("meta de 270 embaladas batida");
    expect(meio.chips.map((c) => c.texto)).toEqual([
      "2 m · 6 pacotes",
      "3 m · 15 pacotes",
      "4 m · 6 pacotes",
      "Tablet Teste",
      "maior perda do período",
    ]);
    expect(metricas.map((m) => [m.rotulo, m.valor])).toEqual([
      ["Embaladas", "270"],
      ["Defeitos", "73"],
      ["% perda", "21,3%"],
      ["Ritmo", "45/h"],
    ]);
  });

  it("09/11 aberto: medidas, Defeitos e Tempo (CA2)", () => {
    expect(cartoesDoTeste(h.dias[0])).toEqual([
      expect.objectContaining({ nome: "2 m · 1 m²", valor: "60" }),
      { nome: "3 m · 1,5 m²", valor: "150", tom: "setor", linhas: [{ rotulo: "Pacotes", valor: "15" }, { rotulo: "Área embalada", valor: "225 m²" }] },
      expect.objectContaining({ nome: "4 m · 2 m²", valor: "60" }),
      { nome: "Defeitos", valor: "73", tom: "perda", linhas: [{ rotulo: "Caninho · 56%", valor: "41" }, { rotulo: "Cabeçote · 44%", valor: "32" }] },
      { nome: "Tempo", valor: "7h37", tom: "acao", linhas: [{ rotulo: "Início → fim", valor: "07:14 → 16:45" }, { rotulo: "Parado", valor: "0h38" }] },
    ]);
  });

  it("busca de dia: sex, 21, dd/mm, sem acento, hoje e o contador (CA4)", () => {
    const dias = histTeste["30-dias"].historico!.dias.map((d) => ({ dia: d.dia, semana: d.semana, ehHoje: d.ehHoje }));
    expect(dias).toHaveLength(20);
    const achar = (q: string) => dias.filter((d) => casaBusca(termosDaBusca(q), d)).map((d) => d.dia);
    expect(achar("sex")).toEqual(["2026-11-06", "2026-10-30", "2026-10-23", "2026-10-16"]);
    expect(achar("21")).toEqual(["2026-10-21"]);
    expect(achar("5")).toEqual(["2026-11-05"]);
    expect(achar("21/1")).toEqual(["2026-10-21"]);
    expect(achar("TERCA")).toEqual(achar("terça"));
    expect(achar("sex 30")).toEqual(["2026-10-30"]);
    expect(casaBusca(["hoje"], { dia: "2026-11-10", semana: "terça", ehHoje: true })).toBe(true);
    expect(contadorDaBusca(4, 20, ["sex"])).toBe("4 de 20 dias");
    expect(contadorDaBusca(1, 1, ["21"])).toBe("1 de 1 dia");
    expect(contadorDaBusca(20, 20, [])).toBe("");
    expect(textoSemAchado(" xx ")).toBe(
      "Nenhum dia encontrado para “xx”. Tente o dia do mês (21) ou o dia da semana (sexta), ou limpe a busca.",
    );
    expect(diasDoTeste(histTeste["30-dias"].historico!)[0].busca).toEqual({ dia: "2026-11-09", semana: "segunda", ehHoje: true });
  });

  it("pior dia só com mais de um dia (CA5) e o dia de hoje (CA6)", () => {
    const hoje = histTeste.hoje.historico!;
    expect(valores(resumoDoTeste(hoje, "hoje")).Dias).toEqual(["1", "dia em curso"]);
    expect(valores(resumoDoTeste(hoje, "hoje")).Defeitos).toEqual(["16", "16,7% de perda"]);
    const { meio } = linhaDoTeste(hoje.dias[0], null);
    expect(semanaDoDia(hoje.dias[0])).toBe("terça · hoje");
    expect(meio.horario.texto).toBe("07:10 → em andamento · 2h11");
    expect(meio.meta.texto).toBe("faltam 190 para a meta de 270 embaladas");
    expect(meio.chips.map((c) => c.texto)).not.toContain("maior perda do período");
  });
});
