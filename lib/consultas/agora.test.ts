// Montagem pura do resumo do agora (SCRUM-39 CA4), sem banco. Máquina em UTC (vitest.config.mts).
import { describe, expect, it } from "vitest";
import {
  type DadosDoAgora,
  type LinhaProducaoDoDia,
  META_DO_DIA_PADRAO,
  montarResumo,
  previsaoDoDia,
  versaoAgregada,
} from "./agora";

const DIA = "2026-11-27";
// 15:36 em São Paulo (UTC−3) = 18:36Z. 8h14 antes = 07:22 SP = 10:22Z.
const AGORA = new Date("2026-11-27T18:36:00Z");
const PRIMEIRO = new Date("2026-11-27T10:22:00Z");

const MEDIDAS = [
  { id: 1, comprimentoM: 2, ordem: 1 },
  { id: 2, comprimentoM: 3, ordem: 2 },
  { id: 3, comprimentoM: 4, ordem: 3 },
  { id: 4, comprimentoM: 5, ordem: 4 },
];

function dados(producao: LinhaProducaoDoDia[], extra: Partial<DadosDoAgora> = {}): DadosDoAgora {
  return {
    dia: DIA,
    nomes: { inj: "Injetora", mon: "Montagem", tes: "Teste & Embalagem" },
    versoes: { inj: 12, mon: 4, tes: 9 },
    producao,
    jornadas: [],
    medidas: MEDIDAS,
    metas: {},
    atividade: {},
    ...extra,
  };
}

const linha = (l: Partial<LinhaProducaoDoDia> & Pick<LinhaProducaoDoDia, "tipo" | "placas">) => ({
  setorId: "inj",
  medidaId: 2,
  primeiroEm: PRIMEIRO,
  ultimoEm: new Date("2026-11-27T18:30:00Z"),
  ...l,
});

describe("montarResumo", () => {
  it("devolve os 3 setores na ordem Injetora, Montagem, Teste & Embalagem, com versão e hora do servidor", () => {
    const r = montarResumo(dados([]), AGORA);
    expect(r.setores.map((s) => s.setorId)).toEqual(["inj", "mon", "tes"]);
    expect(r.setores.map((s) => s.nome)).toEqual(["Injetora", "Montagem", "Teste & Embalagem"]);
    expect(r.setores.map((s) => s.versao)).toEqual([12, 4, 9]);
    expect(r.versao).toBe("2026-11-27:12.4.9");
    expect(r.atualizadoEm).toBe(AGORA.toISOString());
    expect(r.setores.every((s) => s.meta === META_DO_DIA_PADRAO)).toBe(true);
  });

  it("meta por vigência: a lida de meta_setor; setor sem linha = 270 (SCRUM-51)", () => {
    const r = montarResumo(dados([], { metas: { inj: 300, tes: 250 } }), AGORA);
    expect(r.setores.map((s) => s.meta)).toEqual([300, 270, 250]);
    expect(r.setores[0]).toMatchObject({ faltam: 300, pct: 0 });
  });

  it("CA4 · 240 boas de 270 com 8h14 até 15:36: 89%, faltam 30, ritmo 29/h, bate às 16:38", () => {
    const r = montarResumo(
      dados([
        linha({ tipo: "inj_boa2", placas: 230 }),
        linha({ tipo: "inj_boa1", placas: 10 }),
        // Perda e vazio não contam para o valor (mas contam como registro do dia).
        linha({ tipo: "inj_perda_cab_meio", placas: 3 }),
        linha({ tipo: "inj_vazio", placas: 0 }),
      ]),
      AGORA,
    );
    const inj = r.setores[0];
    expect(inj).toMatchObject({
      valor: 240,
      meta: 270,
      pct: 89,
      pctBarra: 89,
      faltam: 30,
      acima: null,
      ritmo: 29,
      previsao: "16:38",
      // Último registro às 15:30 (18:30Z), 6 min antes: o limite da Injetora é 10.
      situacao: "rodando",
      unidade: "boas",
      pausaCategoria: null,
      paradoDesde: null,
      parada: null,
      primeiroEm: PRIMEIRO.toISOString(),
      ultimoEm: "2026-11-27T18:30:00.000Z",
    });
    expect(inj.porMedida).toEqual([{ medidaId: 2, comprimentoM: 3, placas: 240 }]);
  });

  it("CA4 · 387 de 270: 143%, acima +117, previsão batida", () => {
    const r = montarResumo(
      dados([linha({ setorId: "mon", tipo: "mon_placa", placas: 387 })]),
      AGORA,
    );
    const mon = r.setores[1];
    expect(mon).toMatchObject({
      valor: 387,
      pct: 143,
      pctBarra: 100,
      faltam: null,
      acima: 117,
      previsao: "batida",
      situacao: "rodando",
    });
  });

  it("CA4 · sem registro hoje: 0, 0%, faltam 270, ritmo e previsão vazios, sem_producao", () => {
    const r = montarResumo(dados([]), AGORA);
    for (const s of r.setores) {
      expect(s).toMatchObject({
        valor: 0,
        pct: 0,
        faltam: 270,
        acima: null,
        ritmo: null,
        previsao: "—",
        situacao: "sem_producao",
        porMedida: [],
        primeiroEm: null,
        ultimoEm: null,
      });
    }
  });

  it("valor igual à meta mostra acima +0", () => {
    const r = montarResumo(dados([linha({ setorId: "tes", tipo: "tes_pacote", placas: 270 })]), AGORA);
    expect(r.setores[2]).toMatchObject({ valor: 270, faltam: null, acima: 0, previsao: "batida" });
  });

  it("um setor com registro não muda os outros", () => {
    const r = montarResumo(dados([linha({ tipo: "inj_boa2", placas: 50 })]), AGORA);
    expect(r.setores[1]).toMatchObject({ valor: 0, situacao: "sem_producao" });
    expect(r.setores[2]).toMatchObject({ valor: 0, situacao: "sem_producao" });
  });

  it("jornada fechada: situação fechado, ritmo até o fechamento e sem previsão", () => {
    const fechadaEm = new Date("2026-11-27T14:22:00Z"); // 4 h depois do primeiro
    const r = montarResumo(
      dados([linha({ tipo: "inj_boa2", placas: 100 })], {
        jornadas: [{ setorId: "inj", fechadaEm }],
      }),
      AGORA,
    );
    expect(r.setores[0]).toMatchObject({ situacao: "fechado", ritmo: 25, previsao: "—" });
  });

  it("quebra por medida soma só o que conta, na ordem do cadastro", () => {
    const r = montarResumo(
      dados([
        linha({ setorId: "tes", tipo: "tes_pacote", medidaId: 3, placas: 40 }),
        linha({ setorId: "tes", tipo: "tes_pacote", medidaId: 1, placas: 20 }),
        linha({ setorId: "tes", tipo: "tes_defeito_caninho", medidaId: 1, placas: 5 }),
      ]),
      AGORA,
    );
    expect(r.setores[2].porMedida).toEqual([
      { medidaId: 1, comprimentoM: 2, placas: 20 },
      { medidaId: 3, comprimentoM: 4, placas: 40 },
    ]);
  });
});

describe("previsaoDoDia", () => {
  it("previsão que passa da meia-noite vira —", () => {
    // 23:00 SP (02:00Z do dia seguinte), faltam 100 a 10/h = 10 h depois.
    expect(previsaoDoDia(new Date("2026-11-28T02:00:00Z"), 100, 10)).toBe("—");
    expect(previsaoDoDia(AGORA, 30, 29)).toBe("16:38");
  });
});

describe("situação e parada no resumo (SCRUM-47)", () => {
  const ATIVIDADE = { pausaAberta: null, fimUltimaPausa: null, ultimaDispensa: null };
  const ultimo = new Date("2026-11-27T18:24:00Z");

  it("rodando há 12 min sem registro na Injetora → parado_sem_motivo com desde = último registro", () => {
    const r = montarResumo(
      dados([linha({ tipo: "inj_boa2", placas: 10, ultimoEm: ultimo })], {
        atividade: { inj: { ...ATIVIDADE, minutosLimite: 10 } },
      }),
      AGORA,
    );
    expect(r.setores[0]).toMatchObject({
      situacao: "parado_sem_motivo",
      paradoDesde: ultimo.toISOString(),
      pausaCategoria: null,
      parada: {
        tipo: "parado_sem_motivo",
        desde: ultimo.toISOString(),
        avisoEm: "2026-11-27T18:34:00.000Z",
        minutosLimite: 10,
      },
    });
    // Ninguém mais rodando: a versão não tem prazo.
    expect(r.versao).toBe("2026-11-27:12.4.9");
  });

  it("com limite 15 o mesmo setor ainda roda, e a versão leva o prazo (18:39)", () => {
    const r = montarResumo(
      dados([linha({ tipo: "inj_boa2", placas: 10, ultimoEm: ultimo })], {
        atividade: { inj: { ...ATIVIDADE, minutosLimite: 15 } },
      }),
      AGORA,
    );
    expect(r.setores[0]).toMatchObject({ situacao: "rodando", parada: null });
    expect(r.versao).toBe(`2026-11-27:12.4.9:${Date.parse("2026-11-27T18:39:00Z")}`);
  });

  it("pausa aberta → pausado com categoria e motivo; fechado vence a pausa", () => {
    const inicio = new Date("2026-11-27T18:31:00Z");
    const pausaAberta = { categoria: "Manutenção", motivo: "Compressor / ar", inicio, planejada: false };
    const comPausa = dados([linha({ setorId: "tes", tipo: "tes_pacote", placas: 10 })], {
      atividade: { tes: { ...ATIVIDADE, pausaAberta, minutosLimite: 15 } },
    });
    expect(montarResumo(comPausa, AGORA).setores[2]).toMatchObject({
      situacao: "pausado",
      pausaCategoria: "Manutenção",
      paradoDesde: null,
      parada: { tipo: "pausado", categoria: "Manutenção", motivo: "Compressor / ar", desde: inicio.toISOString(), planejada: false },
    });
    const fechado = { ...comPausa, jornadas: [{ setorId: "tes", fechadaEm: AGORA }] };
    expect(montarResumo(fechado, AGORA).setores[2]).toMatchObject({ situacao: "fechado", parada: null });
  });

  it("sem atividade lida usa o limite padrão do setor (Montagem 15)", () => {
    const r = montarResumo(dados([linha({ setorId: "mon", tipo: "mon_placa", placas: 5, ultimoEm: ultimo })]), AGORA);
    expect(r.setores[1].situacao).toBe("rodando");
    expect(r.versao).toBe(`2026-11-27:12.4.9:${Date.parse("2026-11-27T18:39:00Z")}`);
  });
});

describe("versaoAgregada", () => {
  it("junta o dia e as 3 versões; setor sem linha conta 0", () => {
    expect(versaoAgregada(DIA, { inj: 12, mon: 4, tes: 9 })).toBe("2026-11-27:12.4.9");
    expect(versaoAgregada(DIA, { mon: 3 })).toBe("2026-11-27:0.3.0");
  });
});
