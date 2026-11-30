import { describe, expect, it } from "vitest";

import { painelDeBotoes } from "../../components/admin/botoes-tela";
import { LIMITE_SEM_SINAL_MS, situacaoDoBotao, textoDoSinal, validarNomeDoBotao, validarPorta } from "./botoes";

const AGORA = new Date("2026-11-27T12:49:57Z"); // 09:49:57 em São Paulo
const ha = (ms: number) => new Date(AGORA.getTime() - ms);

describe("situação do botão (SCRUM-89 CA6)", () => {
  const de = (ativo: boolean, ultimoHeartbeatEm: Date | null) => situacaoDoBotao({ ativo, ultimoHeartbeatEm }, AGORA);

  it("segue o último sinal de vida: até 2 minutos funciona, depois disso sem sinal", () => {
    expect(LIMITE_SEM_SINAL_MS).toBe(120_000);
    expect(de(true, ha(0))).toBe("funcionando");
    expect(de(true, ha(30_000))).toBe("funcionando");
    expect(de(true, ha(120_000))).toBe("funcionando");
    expect(de(true, ha(120_001))).toBe("sem-sinal");
  });

  it("sem nenhum sinal é nunca conectou; desativado vence os dois", () => {
    expect(de(true, null)).toBe("nunca-conectou");
    expect(de(false, null)).toBe("desativado");
    expect(de(false, ha(0))).toBe("desativado");
  });

  it("a tela recebe a situação e as datas em texto, sem token", () => {
    const painel = painelDeBotoes(
      {
        mesas: [],
        botoes: [
          {
            id: "b",
            nome: "Botão",
            mesaId: "m",
            mesaNumero: 1,
            porta: 1,
            ativo: true,
            ultimoHeartbeatEm: ha(5_000),
            ultimoPulsoEm: ha(24 * 60 * 60_000),
            firmware: "1.0.0",
            rssi: -61,
          },
        ],
      },
      AGORA,
    );
    expect(painel.atualizadoEm).toBe(AGORA.toISOString());
    expect(painel.botoes[0]).toMatchObject({
      situacao: "funcionando",
      ultimoSinal: "Hoje, 09:49",
      ultimoPulso: "Ontem, 09:49",
      wifi: "-61 dBm · bom",
    });
    expect(JSON.stringify(painel)).not.toMatch(/token/i);
  });
});

describe("validações do cadastro", () => {
  it("nome obrigatório de até 60 caracteres", () => {
    expect(validarNomeDoBotao("  Mesa 1 ")).toEqual({ ok: true, nome: "Mesa 1" });
    expect(validarNomeDoBotao("   ")).toEqual({ ok: false });
    expect(validarNomeDoBotao(undefined)).toEqual({ ok: false });
    expect(validarNomeDoBotao("a".repeat(60)).ok).toBe(true);
    expect(validarNomeDoBotao("a".repeat(61)).ok).toBe(false);
  });

  it("porta vazia ou de 1 a 999", () => {
    for (const vazio of [null, undefined, "", "  "]) expect(validarPorta(vazio)).toEqual({ ok: true, porta: null });
    expect(validarPorta("1")).toEqual({ ok: true, porta: 1 });
    expect(validarPorta(999)).toEqual({ ok: true, porta: 999 });
    for (const ruim of ["0", "-1", "1.5", "1000", "um", Number.NaN]) expect(validarPorta(ruim)).toEqual({ ok: false });
  });

  it("força do Wi-Fi em palavras", () => {
    expect(textoDoSinal(null)).toBeNull();
    expect(textoDoSinal(-45)).toBe("-45 dBm · ótimo");
    expect(textoDoSinal(-70)).toBe("-70 dBm · bom");
    expect(textoDoSinal(-75)).toBe("-75 dBm · fraco");
    expect(textoDoSinal(-90)).toBe("-90 dBm · muito fraco");
  });
});
