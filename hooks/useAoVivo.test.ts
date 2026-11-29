// Regras puras do useAoVivo (o efeito em si é conferido no navegador, SCRUM-39 CA6).
import { describe, expect, it } from "vitest";
import {
  RECUO_MS,
  SEM_MUDANCA_ATE_RECUAR_MS,
  lerResposta,
  proximoIntervalo,
  urlComVersao,
  versaoDe,
} from "./useAoVivo";

describe("useAoVivo · regras", () => {
  it("manda ?v= com a última versão (codificada) e nada sem versão", () => {
    expect(urlComVersao("/api/agora", null)).toBe("/api/agora");
    expect(urlComVersao("/api/agora", "2026-11-27:12.4.9")).toBe("/api/agora?v=2026-11-27%3A12.4.9");
    expect(urlComVersao("/api/x?a=1", "3")).toBe("/api/x?a=1&v=3");
  });

  it("recua para 30 s depois de 5 min sem mudança e volta ao intervalo da tela", () => {
    expect(proximoIntervalo(5_000, 0)).toBe(5_000);
    expect(proximoIntervalo(5_000, SEM_MUDANCA_ATE_RECUAR_MS - 1)).toBe(5_000);
    expect(proximoIntervalo(5_000, SEM_MUDANCA_ATE_RECUAR_MS)).toBe(RECUO_MS);
    expect(proximoIntervalo(2_000, 10 * 60_000)).toBe(30_000);
    // A tela que pede para manter o intervalo (Montagem com botão ESP32, SCRUM-88) não recua.
    expect(proximoIntervalo(2_000, 10 * 60_000, true)).toBe(2_000);
    // Tela mais lenta que o recuo não acelera.
    expect(proximoIntervalo(60_000, 10 * 60_000)).toBe(60_000);
  });

  it("{ mudou: false } mantém os dados; resposta nova perde o campo mudou", () => {
    expect(lerResposta({ mudou: false })).toEqual({ mudou: false });
    expect(lerResposta({ mudou: true, versao: "x", setores: [] })).toEqual({
      mudou: true,
      dados: { versao: "x", setores: [] },
    });
  });

  it("lê a versão em texto ou número", () => {
    expect(versaoDe({ versao: "2026-11-27:1.2.3" })).toBe("2026-11-27:1.2.3");
    expect(versaoDe({ versao: 7 })).toBe("7");
    expect(versaoDe({})).toBeNull();
    expect(versaoDe(null)).toBeNull();
  });
});
