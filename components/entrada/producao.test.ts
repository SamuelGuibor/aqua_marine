import { describe, expect, it } from "vitest";

import { textoDoRelogio } from "@/components/casca/Relogio";
import { type LinhaDaArea, rotuloDaLista, textoDaSituacao } from "./producao";
import { textoDaNota } from "./RodapeDaArea";

const linha = (extra: Partial<LinhaDaArea>): LinhaDaArea => ({
  setorId: "inj",
  nome: "Injetora",
  valor: 240,
  meta: 270,
  pctBarra: 89,
  situacao: "rodando",
  pausaCategoria: null,
  paradoDesde: null,
  ...extra,
});

const AGORA = Date.parse("2026-11-03T18:36:00.000Z");

describe("textoDaSituacao", () => {
  it("em produção e sem produção são neutros", () => {
    expect(textoDaSituacao(linha({}), AGORA)).toEqual({ texto: "em produção", atencao: false });
    expect(textoDaSituacao(linha({ valor: 0, situacao: "sem_producao" }), AGORA)).toEqual({
      texto: "sem produção hoje",
      atencao: false,
    });
  });

  it("pausado mostra a categoria em minúsculas, em âmbar", () => {
    expect(textoDaSituacao(linha({ situacao: "pausado", pausaCategoria: "Manutenção" }), AGORA)).toEqual({
      texto: "pausado · manutenção",
      atencao: true,
    });
    expect(textoDaSituacao(linha({ situacao: "pausado" }), AGORA).texto).toBe("pausado");
  });

  it("parada sem motivo conta os minutos desde o início", () => {
    const parada = linha({ situacao: "parado_sem_motivo", paradoDesde: "2026-11-03T18:24:00.000Z" });
    expect(textoDaSituacao(parada, AGORA)).toEqual({ texto: "parada sem motivo · 12 min", atencao: true });
    expect(textoDaSituacao(parada, AGORA + 59_000).texto).toBe("parada sem motivo · 12 min");
    expect(textoDaSituacao(parada, AGORA + 60_000).texto).toBe("parada sem motivo · 13 min");
    expect(textoDaSituacao(linha({ situacao: "parado_sem_motivo" }), AGORA).texto).toBe("parada sem motivo");
  });
});

describe("rotuloDaLista", () => {
  it("com a mesma meta nos três, mostra a meta", () => {
    expect(rotuloDaLista([linha({}), linha({ setorId: "mon" }), linha({ setorId: "tes" })])).toBe(
      "PRODUÇÃO DE HOJE · META 270 POR SETOR",
    );
  });

  it("com metas diferentes ou sem dados, só PRODUÇÃO DE HOJE", () => {
    expect(rotuloDaLista([linha({}), linha({ setorId: "mon", meta: 300 })])).toBe("PRODUÇÃO DE HOJE");
    expect(rotuloDaLista(null)).toBe("PRODUÇÃO DE HOJE");
  });
});

describe("textoDaNota", () => {
  it("sem vínculo e com vínculo", () => {
    expect(textoDaNota(null)).toBe("Este aparelho ainda não está ligado a um setor");
    expect(textoDaNota({ nome: "Tablet Montagem 1", setorNome: "Montagem" })).toBe(
      "Este aparelho é o Tablet Montagem 1 · Montagem",
    );
  });
});

describe("textoDoRelogio", () => {
  it("dia da semana, data e hora no fuso da fábrica", () => {
    expect(textoDoRelogio(new Date(AGORA))).toBe("Terça, 03/11 · 15:36");
  });
});
