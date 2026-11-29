import { describe, expect, it } from "vitest";

import { rhPedidos } from "@/lib/exemplos/rh-pedidos";

import {
  type DadosDaTela,
  etapasDaOP,
  graficoPorDia,
  lerFiltro,
  linhasDeMovimentacao,
  niveisDoEstoque,
  numerosDoTopo,
  opsPorEstado,
} from "./contas";

const padrao = rhPedidos.padrao.dados as DadosDaTela;
const varias = rhPedidos["varias-ops"].dados as DadosDaTela;
const valor = (d: DadosDaTela, f: number | null, id: string) => numerosDoTopo(d, f).find((n) => n.id === id)!;

describe("números do topo (SCRUM-74 CA1, CA4)", () => {
  it("exemplo do protótipo: 384 disponíveis com 3.840 placas, 12 hoje com 42% da média até 09:45", () => {
    expect(valor(padrao, null, "disponivel")).toMatchObject({ valor: "384", nota: "todas · 3.840 placas" });
    expect(valor(padrao, null, "hoje")).toMatchObject({ valor: "12", nota: "42% da média · até 09:45" });
    expect(valor(padrao, null, "hoje").barra).toBeCloseTo((12 / 28.8) * 100);
    expect(valor(padrao, null, "reservado")).toMatchObject({ valor: "100", nota: "para 1 OP" });
  });

  it("Todas soma as quatro medidas, com as placas reais", () => {
    expect(valor(varias, null, "disponivel")).toMatchObject({ valor: "392", nota: "todas · 3.920 placas" });
    expect(valor(varias, 2, "disponivel")).toMatchObject({ valor: "8", nota: "2 m · 80 placas" });
  });

  it("medida sem dados e sem pacote hoje", () => {
    expect(valor(padrao, 4, "disponivel")).toMatchObject({ valor: "—", nota: "4 m · sem dados" });
    expect(valor(padrao, 4, "hoje")).toMatchObject({ valor: "0", nota: "sem 4 m hoje", barra: null });
    expect(valor(varias, null, "expedido")).toMatchObject({ valor: "60", nota: "saídas em novembro" });
  });

  it("o filtro da URL só vale para medida ativa", () => {
    expect(lerFiltro("3", padrao.medidas)).toBe(3);
    expect(lerFiltro("7", padrao.medidas)).toBeNull();
  });
});

describe("nível por medida (SCRUM-74 CA2)", () => {
  it("sem dados, OK e abaixo do mínimo; o número de cima é o disponível", () => {
    const [m2, m3] = niveisDoEstoque(varias);
    expect(m2).toMatchObject({ situacao: "baixa", textoSituacao: "abaixo do mínimo", minimo: 20 });
    expect(m3).toMatchObject({ situacao: "ok", valor: 502, numero: 384, reservado: 118 });
    expect(niveisDoEstoque(padrao)[0]).toMatchObject({ situacao: "sem-dados", valor: null });
  });
});

describe("pacotes por dia (SCRUM-74 CA1)", () => {
  it("144 em 7 dias, média 28,8, hoje listrado", () => {
    const g = graficoPorDia(padrao);
    expect(g.nota).toBe("144 em 7 dias");
    expect(g.linhas).toEqual([{ tipo: "media", valor: 28.8, texto: "média 28,8" }]);
    expect(g.dias.map((d) => `${d.dia} ${d.semana} ${d.valor}`)).toEqual([
      "03/11 ter 36",
      "04/11 qua 33",
      "05/11 qui 25",
      "06/11 sex 23",
      "09/11 seg 27",
      "10/11 hoje 12",
    ]);
  });
});

describe("ordens de produção (SCRUM-75 CA1, CA3)", () => {
  it("por estado, com busca por número e cliente; filtro de medida esconde as outras", () => {
    expect(opsPorEstado(padrao, { busca: "", filtro: null }).concluida.map((o) => o.codigo)).toEqual(["OP-00015"]);
    const porBusca = opsPorEstado(varias, { busca: "horiz", filtro: null });
    expect([...porBusca.aberta, ...porBusca.em_producao, ...porBusca.concluida].map((o) => o.codigo)).toEqual(["OP-00016"]);
    const de4 = opsPorEstado(varias, { busca: "", filtro: 4 });
    expect(de4.aberta.map((o) => o.codigo)).toEqual(["OP-00017"]);
    // Abertas: a entrega mais próxima primeiro, sem data no fim.
    expect(opsPorEstado(varias, { busca: "", filtro: null }).aberta.map((o) => o.codigo)).toEqual(["OP-00017", "OP-00018"]);
  });

  it("etapas da OP-00015: criada, reservada, 100 de 100, expedição não registrada", () => {
    expect(etapasDaOP(padrao.ops[0]).map((e) => [e.nome, e.texto, e.estado])).toEqual([
      ["Criada", "22/09/2026", "feita"],
      ["Estoque reservado", "separado para esta OP", "feita"],
      ["Pacotes atendidos", "100 de 100", "cumprida"],
      ["Expedição", "não registrada", "pendente"],
    ]);
  });
});

describe("movimentações (SCRUM-76 CA1, CA2)", () => {
  it("hoje com hora, os dias anteriores só com a data, quantidade com sinal", () => {
    const l = linhasDeMovimentacao(padrao, null);
    expect(l.slice(0, 5).map((x) => [x.quando, x.textoTipo, x.medidas, x.quantidade])).toEqual([
      ["10/11 09:45", "Entrada", "3 m · 1,5 m²", "+12"],
      ["09/11", "Entrada", "3 m · 1,5 m²", "+27"],
      ["06/11", "Entrada", "3 m · 1,5 m²", "+23"],
      ["05/11", "Entrada", "3 m · 1,5 m²", "+25"],
      ["04/11", "Entrada", "3 m · 1,5 m²", "+33"],
    ]);
  });

  it("medidas somadas, expedição negativa e o filtro esmaecendo sem tirar", () => {
    const l = linhasDeMovimentacao(varias, 4);
    expect(l.find((x) => x.id === "entrada-2026-11-09")).toMatchObject({ medidas: "2, 3 e 4 m", esmaecida: false });
    expect(l.find((x) => x.tipo === "expedicao")).toMatchObject({ quantidade: "−60", positiva: false, esmaecida: true });
    expect(l.find((x) => x.tipo === "reserva")).toMatchObject({ quantidade: "12", positiva: false });
    expect(l).toHaveLength(varias.movimentacoes.length);
  });
});
