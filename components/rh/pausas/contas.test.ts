// SCRUM-77 CA1 a CA5 e CA7, SCRUM-78 CA2 e CA4/CA5: as contas da tela com os dados do protótipo.
import { describe, expect, it } from "vitest";

import {
  AGORA_PAUSAS,
  dadosPausasDeExemplo,
  ID_SEM_MOTIVO_INJ,
  PAUSAS_DE_HOJE,
  setorDoResumo,
} from "@/lib/exemplos/rh-pausas-dados";

import {
  barrasPorMotivo,
  lerMotivo,
  lerPeriodo,
  linhaDoTempoDeHoje,
  linhasDoRegistro,
  motivosDoSetor,
  notaDoRegistro,
  numerosDasPausas,
  opcoesDePeriodo,
  podeSalvarClassificacao,
  setoresAgora,
  textoDoPeriodo,
} from "./contas";

const AGORA = new Date(AGORA_PAUSAS).getTime();
const dados = dadosPausasDeExemplo();
const valores = (n: ReturnType<typeof numerosDasPausas>) => n.map((x) => [x.valor, x.nota]);

describe("cabeçalho", () => {
  it("períodos e texto do período", () => {
    expect(opcoesDePeriodo(dados).map((o) => o.texto)).toEqual(["Hoje", "Ontem", "Novembro"]);
    expect(opcoesDePeriodo(dados).map((o) => o.longo)).toEqual(["Hoje", "Ontem · 09/11", "Novembro até agora"]);
    expect(textoDoPeriodo(dados, "hoje")).toBe("hoje, 07:00 até agora");
    expect(textoDoPeriodo(dados, "ontem")).toBe("segunda, 09/11");
    expect(textoDoPeriodo(dados, "mes")).toBe("novembro, 03/11 até agora");
    expect(lerPeriodo("x")).toBe("hoje");
    expect(lerMotivo("refeicao", dados.config.categorias)).toBeNull();
    expect(lerMotivo("sem", dados.config.categorias)).toBe("sem");
  });
});

describe("números (77 CA1, CA4, CA7)", () => {
  it("Hoje · Todos: 1h26 · 5 (+ 2 de refeição) · 4 avisos, 1 sem resposta · Manutenção 43 min · 50%", () => {
    const n = numerosDasPausas(dados, "hoje", null, AGORA);
    expect(valores(n)).toEqual([
      ["1h26", "sem contar refeição · hoje"],
      ["5", "+ 2 de refeição"],
      ["4", "1 sem resposta · classificar"],
      ["Manutenção", "43 min · 50% do tempo parado"],
    ]);
    expect(n[2].tom).toBe("atencao");
  });

  it("Montagem: só a Montagem", () => {
    expect(valores(numerosDasPausas(dados, "hoje", "mon", AGORA))).toEqual([
      ["18 min", "sem contar refeição · hoje"],
      ["1", "+ 1 de refeição"],
      ["1", "todos respondidos"],
      ["Falta de material", "18 min · 100% do tempo parado"],
    ]);
  });

  it("sem pausa no filtro: 0 min, 0, todos respondidos, nenhuma parada", () => {
    const vazio = dadosPausasDeExemplo([]);
    expect(valores(numerosDasPausas(vazio, "hoje", null, AGORA))).toEqual([
      ["0 min", "sem contar refeição · hoje"],
      ["0", "+ 0 de refeição"],
      ["0", "todos respondidos"],
      ["—", "nenhuma parada"],
    ]);
  });

  it("ontem conta a dispensa em Avisos", () => {
    const n = numerosDasPausas(dados, "ontem", "mon", AGORA);
    expect(n[2].valor).toBe("2");
  });
});

describe("tempo parado por motivo (77 CA2, CA3)", () => {
  it("ordem do tablet, só com tempo, Sem motivo sempre; rodapé da refeição", () => {
    const b = barrasPorMotivo(dados, "hoje", null, AGORA);
    expect(b.linhas.map((l) => [l.nome, l.texto, l.extra])).toEqual([
      ["Manutenção", "43 min", "2 paradas"],
      ["Falta de material", "18 min", "1 parada"],
      ["Troca de medida", "12 min", "1 parada"],
      ["Sem motivo", "13 min", "1 parada"],
    ]);
    expect(b.nota).toBe("1h26 hoje · toque para filtrar");
    expect(b.refeicao).toEqual({ tempo: "20 min", pausas: "2 pausas" });
  });

  it("Sem motivo zerado: '—' e '0 paradas'", () => {
    const b = barrasPorMotivo(dados, "hoje", "mon", AGORA);
    expect(b.linhas.at(-1)).toMatchObject({ nome: "Sem motivo", texto: "—", extra: "0 paradas" });
  });

  it("filtro de motivo: o registro só daquele motivo; os números não mudam", () => {
    const linhas = linhasDoRegistro(dados, { periodo: "hoje", setor: null, motivo: "manutencao" }, AGORA);
    expect(linhas.map((l) => l.motivo)).toEqual(["Manutenção › Compressor / ar", "Manutenção › Molde"]);
  });
});

describe("registro (77 CA5, CA7)", () => {
  it("mais recente primeiro, em andamento só com a hora, sem motivo com Classificar, origens", () => {
    const linhas = linhasDoRegistro(dados, { periodo: "hoje", setor: null, motivo: null }, AGORA);
    expect(linhas).toHaveLength(7);
    expect(linhas[0]).toMatchObject({ quando: "09:45", duracao: null, emAndamento: true, motivo: "Refeição › Café", planejada: true });
    const sem = linhas.find((l) => l.id === ID_SEM_MOTIVO_INJ)!;
    expect(sem).toMatchObject({ quando: "07:52–08:05", duracao: "13 min", motivo: "Sem motivo", semMotivo: true });
    expect(sem.origem).toEqual({ texto: "Aviso às 08:02 · sem resposta", atencao: true, icone: "alerta" });
    const molde = linhas.find((l) => l.motivo === "Manutenção › Molde")!;
    expect(molde).toMatchObject({ quando: "08:12–08:31", duracao: "19 min", descricoes: ["Molde de 3 m vazando água na saída"] });
    expect(molde.origem.texto).toBe("Aviso do tablet · respondeu 08:23");
    expect(linhas.find((l) => l.motivo === "Troca de medida › Troca de medida")?.origem.texto).toBe("Operador pausou");
    expect(notaDoRegistro(dados, { periodo: "hoje", setor: null, motivo: null }, linhas.length, AGORA)).toBe("7 pausas hoje");
  });

  it("mês: só hoje e ontem, com 'ontem · ' e a nota do mês", () => {
    const f = { periodo: "mes" as const, setor: null, motivo: null };
    const linhas = linhasDoRegistro(dados, f, AGORA);
    expect(linhas).toHaveLength(13);
    expect(linhas.at(-1)?.duracao).toBe("ontem · 7 min");
    expect(notaDoRegistro(dados, f, linhas.length, AGORA)).toBe("novembro tem 14 paradas e 7 refeições · aqui, hoje e ontem");
  });

  it("vazio", () => {
    expect(linhasDoRegistro(dadosPausasDeExemplo([]), { periodo: "hoje", setor: null, motivo: null }, AGORA)).toEqual([]);
  });

  it("classificada pelo RH: motivo e origem novos (78 CA4)", () => {
    const d = dadosPausasDeExemplo();
    const p = d.pausas.find((x) => x.id === ID_SEM_MOTIVO_INJ)!;
    Object.assign(p, { categoriaId: "manutencao", motivoTexto: "Molde", origem: "rh", descricaoRh: "conversado" });
    const linha = linhasDoRegistro(d, { periodo: "hoje", setor: null, motivo: null }, AGORA).find((l) => l.id === p.id)!;
    expect(linha).toMatchObject({ motivo: "Manutenção › Molde", semMotivo: false, descricoes: ["conversado"] });
    expect(linha.origem.texto).toBe("Classificada pelo RH");
    expect(numerosDasPausas(d, "hoje", null, AGORA)[0].valor).toBe("1h26");
    expect(numerosDasPausas(d, "hoje", null, AGORA)[2].nota).toBe("todos respondidos");
    expect(barrasPorMotivo(d, "hoje", null, AGORA).linhas[0]).toMatchObject({ nome: "Manutenção", texto: "56 min" });
  });
});

describe("linha do tempo (77 CA4)", () => {
  it("três trilhas, do início da jornada até agora; o filtro esmaece", () => {
    const l = linhaDoTempoDeHoje(dados, "mon", AGORA);
    expect(l).toMatchObject({ inicio: "07:00", fim: "09:49" });
    expect(l.trilhas.map((t) => [t.id, t.esmaecida, t.blocos.length])).toEqual([
      ["inj", true, 2],
      ["mon", false, 2],
      ["tes", true, 3],
    ]);
    expect(l.trilhas[0].blocos[0]).toMatchObject({ inicio: "07:52", fim: "08:05", tom: "sem", categoria: "Sem motivo" });
    expect(l.trilhas[2].blocos[2]).toMatchObject({ inicio: "09:45", fim: null, tom: "refeicao" });
  });
});

describe("setores agora (77 CA5, 79 CA3)", () => {
  it("rodando com a última contagem e a regra; pausado âmbar com motivo e desde", () => {
    const c = setoresAgora(dados.resumo, dados, null, AGORA);
    expect(c[0]).toMatchObject({ tom: "rodando", estado: "Rodando", linha1: "Última placa às 09:48", linha2: "avisa depois de 10 min sem contar" });
    expect(c[1]).toMatchObject({ linha1: "Último pulso às 09:47", linha2: "avisa depois de 15 min sem contar" });
    expect(c[2]).toMatchObject({ tom: "pausado", estado: "Pausado · 4 min", linha1: "Refeição › Café", linha2: "desde 09:45 · o operador pausou" });
    // Os minutos andam com o relógio.
    expect(setoresAgora(dados.resumo, dados, null, AGORA + 3 * 60_000)[2].estado).toBe("Pausado · 7 min");
  });

  it("regra nova muda o texto; filtro esmaece; parado sem motivo em alerta", () => {
    const novo = { ...dados, config: { ...dados.config, minutos: { ...dados.config.minutos, inj: 20 } } };
    expect(setoresAgora(novo.resumo, novo, "inj", AGORA).map((x) => [x.linha2, x.esmaecido])[0]).toEqual([
      "avisa depois de 20 min sem contar",
      false,
    ]);
    const parado = setorDoResumo("mon", {
      situacao: "parado_sem_motivo",
      parada: { tipo: "parado_sem_motivo", desde: "2026-11-10T12:30:00.000Z", avisoEm: "2026-11-10T12:45:00.000Z", minutosLimite: 15 },
    });
    const r = { ...dados.resumo, setores: [dados.resumo.setores[0], parado, dados.resumo.setores[2]] };
    expect(setoresAgora(r, dados, "inj", AGORA)[1]).toMatchObject({
      tom: "alerta",
      estado: "Parado · 19 min",
      linha1: "Sem motivo",
      linha2: "desde 09:30 · o tablet avisou às 09:45",
      esmaecido: true,
    });
  });
});

describe("classificar (78 CA2)", () => {
  it("Manutenção da Injetora: 6 motivos; exige motivo; Outro sem segundo passo", () => {
    const manut = dados.config.categorias.find((c) => c.id === "manutencao")!;
    expect(motivosDoSetor(manut, "inj").map((m) => m.nome)).toEqual([
      "Molde",
      "Resistência / aquecimento",
      "Sistema hidráulico",
      "Bico / canhão",
      "Refrigeração",
      "Painel elétrico",
    ]);
    expect(podeSalvarClassificacao(manut, null, "inj")).toBe(false);
    expect(podeSalvarClassificacao(manut, motivosDoSetor(manut, "inj")[0].id, "inj")).toBe(true);
    expect(podeSalvarClassificacao(manut, motivosDoSetor(manut, "mon")[0].id, "inj")).toBe(false);
    const outro = dados.config.categorias.find((c) => c.id === "outro")!;
    expect(podeSalvarClassificacao(outro, null, "inj")).toBe(true);
    expect(podeSalvarClassificacao(undefined, null, "inj")).toBe(false);
  });

  it("o exemplo tem 7 pausas hoje", () => {
    expect(PAUSAS_DE_HOJE).toHaveLength(7);
  });
});
