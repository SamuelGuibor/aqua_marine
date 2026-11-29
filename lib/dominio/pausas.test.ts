// detectarParada (SCRUM-47 CA5), sem banco.
import { describe, expect, it } from "vitest";

import { versaoAindaVale, versaoComPrazo } from "./setor-estado";
import { detectarParada, type EntradaParada, temposDoDia, textoDaPausa, ultimaAtividade } from "./pausas";

const ULTIMO = new Date("2026-11-27T18:24:00Z"); // 15:24 em São Paulo
const depois = (min: number, de = ULTIMO) => new Date(de.getTime() + min * 60_000);

const entrada = (e: Partial<EntradaParada> = {}): EntradaParada => ({
  agora: depois(9),
  fechado: false,
  ultimoRegistroEm: ULTIMO,
  pausaAberta: null,
  fimUltimaPausa: null,
  ultimaDispensa: null,
  minutosLimite: 10,
  ...e,
});

describe("detectarParada (CA5)", () => {
  it("9 min sem registro na Injetora (limite 10) → rodando, com a hora do aviso", () => {
    expect(detectarParada(entrada())).toEqual({ tipo: "rodando", ultimaAtividadeEm: ULTIMO, avisoEm: depois(10) });
  });

  it("12 min → parado_sem_motivo com desde = último registro e aviso = desde + 10", () => {
    expect(detectarParada(entrada({ agora: depois(12) }))).toEqual({
      tipo: "parado_sem_motivo",
      desde: ULTIMO,
      avisoEm: depois(10),
      minutosLimite: 10,
    });
  });

  it("exatamente no limite já é parada", () => {
    expect(detectarParada(entrada({ agora: depois(10) })).tipo).toBe("parado_sem_motivo");
  });

  it("pausa aberta → pausado, com categoria, motivo, início e planejada", () => {
    const inicio = depois(2);
    const p = detectarParada(
      entrada({
        agora: depois(40),
        pausaAberta: { categoria: "Manutenção", motivo: "Compressor / ar", inicio, planejada: false },
      }),
    );
    expect(p).toEqual({ tipo: "pausado", categoria: "Manutenção", motivo: "Compressor / ar", desde: inicio, planejada: false });
  });

  it("pausa aberta sem categoria aparece como Sem motivo; pausa vale mesmo sem registro hoje", () => {
    const p = detectarParada(
      entrada({ ultimoRegistroEm: null, pausaAberta: { categoria: null, motivo: null, inicio: ULTIMO, planejada: false } }),
    );
    expect(p).toMatchObject({ tipo: "pausado", categoria: "Sem motivo", motivo: null });
  });

  it("dia sem nenhum registro → sem_producao (nunca parada)", () => {
    expect(detectarParada(entrada({ ultimoRegistroEm: null, agora: depois(300) }))).toEqual({ tipo: "sem_producao" });
  });

  it("dia fechado → fechado, mesmo com pausa aberta ou muito tempo parado", () => {
    expect(detectarParada(entrada({ fechado: true, agora: depois(300) }))).toEqual({ tipo: "fechado" });
    expect(
      detectarParada(
        entrada({ fechado: true, pausaAberta: { categoria: "Refeição", motivo: "Almoço", inicio: ULTIMO, planejada: true } }),
      ),
    ).toEqual({ tipo: "fechado" });
  });

  it("o fim da última pausa e o 'Não parou' reiniciam a contagem", () => {
    const fim = depois(5);
    expect(detectarParada(entrada({ agora: depois(12), fimUltimaPausa: fim }))).toMatchObject({
      tipo: "rodando",
      ultimaAtividadeEm: fim,
    });
    const dispensa = depois(11);
    expect(detectarParada(entrada({ agora: depois(20), ultimaDispensa: dispensa }))).toMatchObject({ tipo: "rodando" });
    expect(detectarParada(entrada({ agora: depois(22), ultimaDispensa: dispensa }))).toMatchObject({
      tipo: "parado_sem_motivo",
      desde: dispensa,
    });
  });

  it("última atividade = o maior dos três", () => {
    expect(ultimaAtividade({ ultimoRegistroEm: ULTIMO, fimUltimaPausa: depois(-5), ultimaDispensa: null })).toEqual(ULTIMO);
    expect(ultimaAtividade({ ultimoRegistroEm: ULTIMO, fimUltimaPausa: null, ultimaDispensa: depois(3) })).toEqual(depois(3));
    expect(ultimaAtividade({ ultimoRegistroEm: null, fimUltimaPausa: null, ultimaDispensa: null })).toBeNull();
  });
});

describe("versão com prazo (a parada aparece no polling sem escrita)", () => {
  const base = "2026-11-27:12";
  it("sem prazo é só a base; com prazo, `:<ms>` no fim", () => {
    expect(versaoComPrazo(base, null)).toBe(base);
    expect(versaoComPrazo(base, depois(10))).toBe(`${base}:${depois(10).getTime()}`);
  });

  it("a versão com prazo vale até o prazo; depois, não", () => {
    const v = versaoComPrazo(base, depois(10));
    expect(versaoAindaVale(v, base, depois(9))).toBe(true);
    expect(versaoAindaVale(v, base, depois(10))).toBe(false);
    expect(versaoAindaVale(base, base, depois(300))).toBe(true);
  });

  it("outra base, base que só começa igual ou prazo malformado não valem", () => {
    expect(versaoAindaVale("2026-11-27:13", base, ULTIMO)).toBe(false);
    expect(versaoAindaVale("2026-11-27:123", base, ULTIMO)).toBe(false);
    expect(versaoAindaVale(`${base}:abc`, base, ULTIMO)).toBe(false);
    expect(versaoAindaVale(null, base, ULTIMO)).toBe(false);
  });
});

describe("temposDoDia (CA7)", () => {
  const ini = new Date("2026-11-27T10:00:00Z");
  const h = (horas: number) => new Date(ini.getTime() + horas * 3_600_000);

  it("dia de 8 h com 1 h de Refeição e 20 min de Manutenção → refeição 60, parado 20, ativo 400 (6h40)", () => {
    expect(
      temposDoDia(ini, h(8), [
        { inicio: h(3), fim: h(4), planejada: true },
        { inicio: h(5), fim: new Date(h(5).getTime() + 20 * 60_000), planejada: false },
      ]),
    ).toEqual({ refeicaoMin: 60, paradoMin: 20, ativoMin: 400 });
  });

  it("pausa aberta vai até o fim; pedaço fora do dia não conta; sobreposição conta uma vez", () => {
    expect(temposDoDia(ini, h(2), [{ inicio: h(1), fim: null, planejada: false }])).toEqual({
      refeicaoMin: 0,
      paradoMin: 60,
      ativoMin: 60,
    });
    expect(temposDoDia(ini, h(2), [{ inicio: h(-1), fim: h(0.5), planejada: false }]).paradoMin).toBe(30);
    expect(
      temposDoDia(ini, h(4), [
        { inicio: h(1), fim: h(2), planejada: true },
        { inicio: h(1.5), fim: h(2.5), planejada: false },
        { inicio: h(2), fim: h(3), planejada: false },
      ]),
    ).toEqual({ refeicaoMin: 60, paradoMin: 60, ativoMin: 120 });
  });

  it("textoDaPausa: o motivo, ou a categoria", () => {
    expect(textoDaPausa({ categoria: "Manutenção", motivo: "Molde" })).toBe("Molde");
    expect(textoDaPausa({ categoria: "Outro", motivo: null })).toBe("Outro");
  });
});
