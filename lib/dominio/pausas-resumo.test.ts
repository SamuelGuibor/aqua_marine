// SCRUM-77 CA1, CA2, CA7 e SCRUM-78 CA4/CA5: as contas do resumo de pausas.
import { describe, expect, it } from "vitest";

import { formatarTempoParado, minutosDaPausa, type PausaParaResumo, resumoPausas } from "./pausas-resumo";

const DIA = "2026-11-10";
const AGORA = new Date("2026-11-10T12:49:57Z"); // 09:49:57
const h = (hhmm: string) => `${DIA}T${hhmm}:00-03:00`;
const p = (ini: string, fim: string | null, categoriaId: string | null, extra: Partial<PausaParaResumo> = {}): PausaParaResumo => ({
  dia: DIA,
  inicio: h(ini),
  fim: fim ? h(fim) : null,
  categoriaId,
  planejada: categoriaId === "refeicao",
  avisoEm: null,
  ...extra,
});

/** O dia do protótipo (terça 10/11). */
const HOJE: PausaParaResumo[] = [
  p("07:52", "08:05", null, { avisoEm: h("08:02") }),
  p("08:12", "08:31", "manutencao", { avisoEm: h("08:22") }),
  p("08:40", "08:58", "falta_material", { avisoEm: h("08:55") }),
  p("09:00", "09:15", "refeicao"),
  p("07:30", "07:42", "troca_medida"),
  p("08:20", "08:44", "manutencao", { avisoEm: h("08:35") }),
  p("09:45", null, "refeicao"),
];
const ORDEM = ["manutencao", "falta_material", "troca_medida", "refeicao", "energia_ar_agua", "pessoas", "outro"];

describe("resumoPausas", () => {
  it("dia do protótipo: 1h26, 5 paradas + 2 refeições, 4 avisos (1 sem resposta), Manutenção 43 min · 50% (77 CA1)", () => {
    const r = resumoPausas(HOJE, { agora: AGORA, ordem: ORDEM });
    expect(r.tempoParadoMin).toBe(86);
    expect(formatarTempoParado(r.tempoParadoMin)).toBe("1h26");
    expect(r.paradas).toBe(5);
    expect(r.refeicoes).toBe(2);
    expect(r.avisos).toBe(4);
    expect(r.semResposta).toBe(1);
    expect(r.maiorCausa).toEqual({ categoriaId: "manutencao", minutos: 43, pctDoParado: 50 });
    expect(r.porCategoria.sem).toEqual({ minutos: 13, paradas: 1 });
    // A soma das categorias é o tempo parado.
    expect(Object.values(r.porCategoria).reduce((s, t) => s + t.minutos, 0)).toBe(r.tempoParadoMin);
  });

  it("refeição fica fora do parado e das paradas; a sem motivo entra nos dois (77 CA2)", () => {
    const r = resumoPausas([p("09:00", "09:15", "refeicao"), p("07:52", "08:05", null)], { agora: AGORA });
    expect(r).toMatchObject({ tempoParadoMin: 13, paradas: 1, refeicaoMin: 15, refeicoes: 1 });
  });

  it("classificar a sem motivo: sai do 'sem', entra na categoria; tempo igual; um a menos sem resposta (78 CA4)", () => {
    const classificada = HOJE.map((x, i) => (i === 0 ? { ...x, categoriaId: "manutencao" } : x));
    const r = resumoPausas(classificada, { agora: AGORA, ordem: ORDEM });
    expect(r.tempoParadoMin).toBe(86);
    expect(r.porCategoria.sem).toBeUndefined();
    expect(r.porCategoria.manutencao.minutos).toBe(56);
    expect(r.avisos).toBe(4);
    expect(r.semResposta).toBe(0);
  });

  it("classificar como Refeição tira do parado e soma nas refeições (78 CA5)", () => {
    const comoCafe = HOJE.map((x, i) => (i === 0 ? { ...x, categoriaId: "refeicao", planejada: true } : x));
    const r = resumoPausas(comoCafe, { agora: AGORA, ordem: ORDEM });
    expect(r.tempoParadoMin).toBe(73);
    expect(r.paradas).toBe(4);
    expect(r.refeicoes).toBe(3);
    expect(r.refeicaoMin).toBe(15 + 5 + 13);
  });

  it("sem pausa: zeros e nenhuma maior causa (77 CA7)", () => {
    const r = resumoPausas([], { agora: AGORA, dispensas: 0 });
    expect(r).toMatchObject({ tempoParadoMin: 0, paradas: 0, avisos: 0, semResposta: 0, maiorCausa: null });
  });

  it("dispensas contam como aviso", () => {
    expect(resumoPausas([], { agora: AGORA, dispensas: 2 }).avisos).toBe(2);
  });

  it("pausa em andamento conta até agora; de dia passado, até o fim do dia", () => {
    expect(minutosDaPausa(p("09:45", null, "refeicao"), AGORA)).toBe(5);
    expect(minutosDaPausa({ dia: "2026-11-09", inicio: "2026-11-09T23:50:00-03:00", fim: null }, AGORA)).toBe(10);
  });
});

describe("formatarTempoParado", () => {
  it("'43 min' abaixo de 60 e '1h26' a partir de 60", () => {
    expect(formatarTempoParado(0)).toBe("0 min");
    expect(formatarTempoParado(43)).toBe("43 min");
    expect(formatarTempoParado(60)).toBe("1h00");
    expect(formatarTempoParado(367)).toBe("6h07");
  });
});
