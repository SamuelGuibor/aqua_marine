import { describe, expect, it } from "vitest";

import { placasValidas } from "@/hooks/usePlacasPorPacote";
import type { EstadoDoSetor, RegistroRecente } from "@/lib/consultas/setor";
import { estadoDeExemplo, hora, idExemplo, MEDIDA, registro } from "@/lib/exemplos/estado-setor";
import { injetora } from "@/lib/exemplos/injetora";
import { teste } from "@/lib/exemplos/teste";
import { aplicarPendentes } from "@/lib/tablet/otimista";
import type { ItemFila } from "@/lib/validacao/sync";

import {
  alvoDoDesfazer,
  type ItemAzulejo,
  medidaAtual,
  registroVisivel,
  resumoDoLote,
  resumoDoPacote,
  telaInjetora,
  telaTeste,
  textoDasOps,
  textoDoRegistro,
  ultimoEvento,
} from "./contas";

const valores = (itens: readonly ItemAzulejo[]) => Object.fromEntries(itens.map((i) => [i.rotulo, i.valor]));
const tons = (itens: readonly ItemAzulejo[]) => Object.fromEntries(itens.map((i) => [i.rotulo, i.tom]));
const agoraDe = (iso: string | undefined) => new Date(iso as string);

describe("Injetora · lote atual (SCRUM-49 CA4) e resumo do dia (SCRUM-52 CA1)", () => {
  const ex = injetora.padrao;
  const t = telaInjetora(ex.estado, agoraDe(ex.agoraFixo));

  it("mostra 240 no lote, Área 360 m², Eficiência 98,8%, Ciclos agora 484 e Δ 484", () => {
    expect(t.lote.boas).toBe(240);
    expect(valores(t.lote.azulejos)).toEqual({
      Área: "360 m²",
      Eficiência: "98,8%",
      "Tempo do lote": "8h 14min",
      "Ciclos no início": "0",
      "Ciclos agora": "484",
      "Δ ciclos do lote": "484",
    });
    expect(t.noLote).toMatchObject({ inj_boa2: 240, inj_boa1: 0, inj_vazio: 1, inj_perda_can_meio: 0 });
  });

  it("mostra 240 / 270, 89%, Faltam 30, Ritmo 29/h, Bate a meta 16:38 e os 12 azulejos na ordem", () => {
    expect(t.dia).toMatchObject({ valor: 240, meta: 270, pct: 89, pctBarra: 89 });
    expect(t.dia.azulejos.map((a) => `${a.rotulo}=${a.valor}`)).toEqual([
      "Faltam=30",
      "Ritmo=29/h",
      "Bate a meta=16:38",
      "Eficiência=98,8%",
      "Perdidas=3",
      "Vazios=1",
      "Ciclos perdidos=3",
      "Lotes hoje=1",
      "Ciclos=484",
      "Área=360 m²",
      "Tempo ativo=8h 14min",
      "Tempo parado=0min",
    ]);
    expect(tons(t.dia.azulejos)).toMatchObject({ Perdidas: "perda", Vazios: "atencao", "Ciclos perdidos": "perda" });
  });

  it("conta as placas boas de hoje em cada tamanho", () => {
    expect(t.porMedida.map((p) => p.placas)).toEqual([0, 240, 0, 0]);
  });

  it("usa a meta do estado (vigência do dia), não 270 fixo", () => {
    const comMeta300 = { ...ex.estado, config: { ...ex.estado.config, meta: 300 } };
    const v = valores(telaInjetora(comMeta300, agoraDe(ex.agoraFixo)).dia.azulejos);
    expect(v.Faltam).toBe("60");
  });
});

describe("Injetora · lotes do dia (SCRUM-50 CA5 e SCRUM-52 CA3)", () => {
  it("no 2º lote, Ciclos no início é o total do dia quando ele abriu", () => {
    const ex = injetora["meta-batida"];
    const t = telaInjetora(ex.estado, agoraDe(ex.agoraFixo));
    // Lote 1: 200×2 + 2 + 2 = 404. Lote 2: 100×2 + 5 + 1 = 206.
    expect(valores(t.lote.azulejos)).toMatchObject({
      "Ciclos no início": "404",
      "Ciclos agora": "610",
      "Δ ciclos do lote": "206",
    });
    expect(t.lote.boas).toBe(105);
  });

  it("com a meta batida: Acima +35 em verde, 'batida', 113% e a barra em 100%", () => {
    const ex = injetora["meta-batida"];
    const t = telaInjetora(ex.estado, agoraDe(ex.agoraFixo));
    expect(t.dia).toMatchObject({ pct: 113, pctBarra: 100 });
    expect(t.dia.azulejos[0]).toEqual({ rotulo: "Acima", valor: "+35", tom: "boa" });
    expect(valores(t.dia.azulejos)["Bate a meta"]).toBe("batida");
    expect(valores(t.dia.azulejos)["Lotes hoje"]).toBe("2");
  });

  it("lote recém-aberto: zerado, Ciclos no início 484, Δ 0, Tempo do lote 0min, tamanho novo", () => {
    const ex = injetora["novo-lote"];
    const t = telaInjetora(ex.estado, agoraDe(ex.agoraFixo));
    expect(t.medida.metros).toBe(4);
    expect(t.lote.boas).toBe(0);
    expect(valores(t.lote.azulejos)).toMatchObject({
      "Tempo do lote": "0min",
      "Ciclos no início": "484",
      "Ciclos agora": "484",
      "Δ ciclos do lote": "0",
      Eficiência: "—",
    });
  });

  it("sem registro no dia: Bate a meta e Eficiência mostram —", () => {
    const ex = injetora["sem-registro"];
    const v = valores(telaInjetora(ex.estado, agoraDe(ex.agoraFixo)).dia.azulejos);
    expect(v["Bate a meta"]).toBe("—");
    expect(v.Eficiência).toBe("—");
    expect(v.Ritmo).toBe("—");
    expect(v["Tempo ativo"]).toBe("0min");
  });

  it("dia fechado: o tempo ativo para no fechamento e não há mais previsão", () => {
    const ex = injetora["dia-fechado"];
    const v = valores(telaInjetora(ex.estado, agoraDe(ex.agoraFixo)).dia.azulejos);
    expect(v["Tempo ativo"]).toBe("9h 40min");
    expect(v["Bate a meta"]).toBe("—");
  });
});

describe("medida atual", () => {
  it("é a do lote aberto; sem lote, a escolhida no aparelho, a do último lote ou 3 m", () => {
    expect(medidaAtual(injetora["novo-lote"].estado)).toBe(MEDIDA.m4);
    const semLote = injetora["sem-registro"].estado;
    expect(medidaAtual(semLote)).toBe(MEDIDA.m3);
    expect(medidaAtual(semLote, MEDIDA.m5)).toBe(MEDIDA.m5);
    expect(medidaAtual(injetora["dia-fechado"].estado)).toBe(MEDIDA.m3);
  });
});

describe("resumo da confirmação (singular e plural)", () => {
  it("Injetora: o resumo do quadro", () => {
    const ex = injetora.padrao;
    const t = telaInjetora(ex.estado, agoraDe(ex.agoraFixo));
    expect(resumoDoLote(t.lote)).toBe("240 placas boas · 3 perdas · 1 cabeça vazia · 360 m² · 8h 14min");
  });

  it("Injetora: singular com 1 e plural com 0", () => {
    expect(resumoDoLote({ boas: 1, perdas: 1, vazios: 0, area: 1.5, tempo: "12min" })).toBe(
      "1 placa boa · 1 perda · 0 cabeças vazias · 1,5 m² · 12min",
    );
  });

  it("Teste: o resumo do quadro e o singular", () => {
    const ex = teste.padrao;
    const t = telaTeste(ex.estado, agoraDe(ex.agoraFixo));
    expect(resumoDoPacote(t.pacote)).toBe("300 placas embaladas · 30 pacotes · 26 defeitos (1 caninho, 25 cabeçote) · 450 m²");
    expect(
      resumoDoPacote({ embaladas: 1, pacotes: 1, defeitos: 1, caninho: 1, cabecote: 0, area: 1.5 }),
    ).toBe("1 placa embalada · 1 pacote · 1 defeito (1 caninho, 0 cabeçote) · 1,5 m²");
  });
});

describe("Último registro e Desfazer em cadeia (SCRUM-52 CA4/CA5, SCRUM-56 CA6)", () => {
  const estado = injetora.padrao.estado;
  const desfazer = (n: number, alvo: string): RegistroRecente => ({
    ...estado.ultimosRegistros.find((r) => r.id === alvo)!,
    id: idExemplo(n),
    natureza: "desfazer",
    quantidade: -1,
    estornaId: alvo,
    ocorridoEm: hora("15:36:30"),
  });
  const lote = estado.lote!.id;

  it("o último '+' do lote aberto pode ser desfeito", () => {
    expect(alvoDoDesfazer(estado.ultimosRegistros, lote)).toBe(idExemplo(101));
    expect(ultimoEvento(estado, "lote")).toEqual({
      em: hora("15:35:48"),
      texto: "+1 placa boa 3 m",
      cor: "boa",
      alvoDesfazer: idExemplo(101),
    });
  });

  it("desfeito, o anterior vira o último e também pode ser desfeito (o mesmo toque nunca duas vezes)", () => {
    const r1 = [desfazer(500, idExemplo(101)), ...estado.ultimosRegistros];
    expect(registroVisivel(r1)?.id).toBe(idExemplo(102));
    expect(alvoDoDesfazer(r1, lote)).toBe(idExemplo(102));
    const r2 = [desfazer(501, idExemplo(102)), ...r1];
    expect(alvoDoDesfazer(r2, lote)).toBe(idExemplo(103));
    expect(textoDoRegistro(registroVisivel(r2)!, "3 m")).toBe("+1 placa boa 3 m");
  });

  it("não aparece depois de um −1 nem para registro de outro lote, nem sem registro", () => {
    const menos = registro(600, {
      tipo: "inj_boa2",
      medidaId: MEDIDA.m3,
      loteId: lote,
      ocorridoEm: hora("15:36:10"),
      quantidade: -1,
    });
    const comMenos = [menos, ...estado.ultimosRegistros];
    expect(alvoDoDesfazer(comMenos, lote)).toBeNull();
    expect(textoDoRegistro(menos, "3 m")).toBe("−1 placa boa 3 m");
    expect(alvoDoDesfazer(estado.ultimosRegistros, idExemplo(77))).toBeNull();
    expect(alvoDoDesfazer([], lote)).toBeNull();
    expect(ultimoEvento(injetora["sem-registro"].estado, "lote")).toBeNull();
  });

  it("depois de fechar o lote, mostra o fechamento, sem Desfazer", () => {
    expect(ultimoEvento(injetora["novo-lote"].estado, "lote")).toMatchObject({
      texto: "Lote 3 m fechado · novo lote 4 m",
      cor: "info",
      alvoDesfazer: null,
    });
    expect(ultimoEvento(teste["novo-pacote"].estado, "pacote")).toMatchObject({
      texto: "Pacote 3 m fechado · novo pacote 4 m",
      alvoDesfazer: null,
    });
  });

  it("o fechamento que a tela acabou de mandar aparece na hora (lote anterior otimista)", () => {
    const novo = idExemplo(800);
    const item = {
      id: idExemplo(801),
      seq: 1,
      setor: "inj",
      ocorridoEm: hora("15:36"),
      tipo: "lote.fechar",
      dados: { loteId: lote, novoLoteId: novo, novaMedidaId: MEDIDA.m2 },
    } as ItemFila;
    const otimista = aplicarPendentes(estado, [{ item, versaoAplicada: null }]);
    expect(ultimoEvento(otimista, "lote")).toMatchObject({ texto: "Lote 3 m fechado · novo lote 2 m", alvoDesfazer: null });
    expect(ultimoEvento(otimista, "lote", { novoLoteId: novo, medidaAntigaId: MEDIDA.m3 })).toMatchObject({
      texto: "Lote 3 m fechado · novo lote 2 m",
      alvoDesfazer: null,
    });
  });

  it("textos de cada tipo", () => {
    const r = (tipo: RegistroRecente["tipo"], quantidade = 1, placas?: number) =>
      registro(1, { tipo, medidaId: MEDIDA.m3, loteId: lote, ocorridoEm: hora("10:00"), quantidade, placas });
    expect(textoDoRegistro(r("inj_boa1"), "3 m")).toBe("+1 placa (1 ciclo) 3 m");
    expect(textoDoRegistro(r("inj_vazio"), "3 m")).toBe("+1 cabeça vazia");
    expect(textoDoRegistro(r("inj_perda_cab_meio"), "3 m")).toBe("Perda · cabeçote meio");
    expect(textoDoRegistro(r("inj_perda_can_total", -1), "3 m")).toBe("−1 perda caninho total");
    expect(textoDoRegistro(r("tes_pacote", 1, 10), "3 m")).toBe("+1 pacote 3 m · 10 placas");
    expect(textoDoRegistro(r("tes_pacote", -1, -8), "3 m")).toBe("−1 pacote 3 m");
    expect(textoDoRegistro(r("tes_defeito_caninho"), "3 m")).toBe("Defeito · caninho 3 m");
    expect(textoDoRegistro(r("tes_defeito_cabecote", -1), "3 m")).toBe("−1 defeito cabeçote 3 m");
  });
});

describe("primeiro toque do dia (sem lote ainda)", () => {
  it("sobe 'no lote' na hora, antes de o servidor abrir o lote", () => {
    const base = injetora["sem-registro"].estado;
    const item = {
      id: idExemplo(900),
      seq: 1,
      setor: "inj",
      ocorridoEm: hora("07:06"),
      tipo: "registro",
      dados: { registroId: idExemplo(901), tipoRegistro: "inj_boa2", quantidade: 1, natureza: "toque", medidaId: MEDIDA.m3 },
    } as ItemFila;
    const e = aplicarPendentes(base, [{ item, versaoAplicada: null }]);
    const t = telaInjetora(e, new Date(hora("07:06")));
    expect(t.noLote.inj_boa2).toBe(1);
    expect(t.lote.boas).toBe(1);
    expect(ultimoEvento(e, "lote")?.alvoDesfazer).toBe(idExemplo(901));
  });
});

describe("Teste & Embalagem · pacote atual (SCRUM-56 CA4) e resumo do dia (CA5)", () => {
  const ex = teste.padrao;
  const t = telaTeste(ex.estado, agoraDe(ex.agoraFixo));

  it("300 embaladas, Testadas 326, Pacotes 30, Defeitos 26, Aprovação 92,0%, % perda 8,0%, 450 m²", () => {
    expect(t.pacote.embaladas).toBe(300);
    expect(valores(t.pacote.azulejos)).toEqual({
      Testadas: "326",
      Pacotes: "30",
      Defeitos: "26",
      Aprovação: "92,0%",
      "% perda": "8,0%",
      "Área embalada": "450 m²",
    });
  });

  it("300 / 270, 111%, Acima +30 verde, batida, Placas/pacote 10,0, barra em 100%", () => {
    expect(t.dia).toMatchObject({ valor: 300, meta: 270, pct: 111, pctBarra: 100, pacotes: 30 });
    expect(t.dia.azulejos.map((a) => `${a.rotulo}=${a.valor}`)).toEqual([
      "Acima=+30",
      "Ritmo=137/h",
      "Bate a meta=batida",
      "Aprovação=92,0%",
      "Defeitos=26",
      "Caninho=1",
      "Cabeçote=25",
      "% perda=8,0%",
      "Testadas=326",
      "Placas/pacote=10,0",
      "Área embalada=450 m²",
      "Tempo ativo=2h 11min",
    ]);
    expect(tons(t.dia.azulejos)).toMatchObject({ Acima: "boa", Aprovação: "boa" });
  });

  it("Aprovação do dia fica âmbar abaixo de 90%", () => {
    const e = teste["abaixo-da-meta"];
    const tt = telaTeste(e.estado, agoraDe(e.agoraFixo));
    expect(tons(tt.dia.azulejos).Aprovação).toBe("atencao");
    expect(valores(tt.dia.azulejos).Aprovação).toBe("88,9%");
  });

  it("2 pacotes de 10 e 1 de 8: 28 embaladas e Placas/pacote 9,3 (SCRUM-57 CA2)", () => {
    const e: EstadoDoSetor = estadoDeExemplo({
      setorId: "tes",
      agora: hora("10:00"),
      situacao: "rodando",
      primeiroEm: hora("09:00"),
      lote: {
        id: idExemplo(1),
        medidaId: MEDIDA.m3,
        sequencia: 1,
        abertoEm: hora("09:00"),
        linhas: [{ tipo: "tes_pacote", quantidade: 3, placas: 28 }],
      },
    });
    const tt = telaTeste(e, new Date(hora("10:00")));
    expect(tt.pacote.embaladas).toBe(28);
    expect(valores(tt.dia.azulejos)["Placas/pacote"]).toBe("9,3");
  });
});

describe("Teste & Embalagem · estoque e OP (SCRUM-59)", () => {
  it("mostra o saldo do tamanho atual; tamanho sem movimento = null", () => {
    expect(telaTeste(teste.padrao.estado, new Date()).estoque).toBe(384);
    expect(telaTeste(teste["novo-pacote"].estado, new Date()).estoque).toBe(52);
    expect(telaTeste(teste["sem-registro"].estado, new Date(), MEDIDA.m2).estoque).toBeNull();
  });

  it("+ Pacote sobe o estoque na hora", () => {
    const base = teste.padrao.estado;
    const item = {
      id: idExemplo(950),
      seq: 1,
      setor: "tes",
      ocorridoEm: hora("09:21"),
      tipo: "registro",
      dados: {
        registroId: idExemplo(951),
        tipoRegistro: "tes_pacote",
        quantidade: 1,
        natureza: "toque",
        loteId: base.lote!.id,
        medidaId: MEDIDA.m3,
        placasNoPacote: 8,
      },
    } as ItemFila;
    const tt = telaTeste(aplicarPendentes(base, [{ item, versaoAplicada: null }]), new Date(hora("09:21")));
    expect(tt.estoque).toBe(385);
    expect(tt.pacote.embaladas).toBe(308);
  });

  it("texto das OP abertas", () => {
    expect(textoDasOps(0)).toBe("Nenhuma aberta");
    expect(textoDasOps(1)).toBe("1 aberta");
    expect(textoDasOps(3)).toBe("3 abertas");
    expect(textoDasOps(1280)).toBe("1.280 abertas");
  });
});

describe("placas por pacote (SCRUM-57 CA1)", () => {
  it("vale o guardado dentro dos limites; fora deles ou sem valor, o padrão", () => {
    expect(placasValidas(null, 10, 1, 30)).toBe(10);
    expect(placasValidas(8, 10, 1, 30)).toBe(8);
    expect(placasValidas(0, 10, 1, 30)).toBe(10);
    expect(placasValidas(31, 10, 1, 30)).toBe(10);
  });
});
