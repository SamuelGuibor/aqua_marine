import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { gerarTokenDoBotao } from "../../lib/auth/token-botao";
import {
  conferirEndereco,
  conferirPino,
  ehPreview,
  conferirPinos,
  explicarResposta,
  gerarConfig,
  gravarBotoes,
  lerBotoes,
  lerConfig,
  SERVIDOR_PADRAO,
  textoEmC,
  tokenTemFormato,
} from "./config.mjs";

const MODELO = readFileSync("firmware/botao-esp32/include/config.example.h", "utf8");
const TOKEN = gerarTokenDoBotao("3f0c8a51-6d2e-4b7a-9c1f-0a5e7d93b214", 1, "segredo-so-de-teste-com-mais-de-32-caracteres");

describe("config.h escrito pelo preparar.mjs (SCRUM-91)", () => {
  const valores = {
    WIFI_NOME: 'Fábrica "2G" \\ galpão',
    WIFI_SENHA: 'a$&b$1"c\\d',
    SERVIDOR_URL: "https://exemplo.vercel.app",
    TOKEN_DO_BOTAO: TOKEN,
    PINO_BOTAO: 0,
    PINO_LED: 5,
    VERCEL_BYPASS: "",
  };

  it("preenche todos os campos do exemplo e lê de volta igual, com aspas, barra e cifrão", () => {
    const texto = gerarConfig(MODELO, valores);
    expect(lerConfig(texto)).toEqual(valores);
    expect(texto).toContain(`#define WIFI_SENHA ${textoEmC(valores.WIFI_SENHA)}`);
    // O que não é perguntado fica como no exemplo.
    expect(texto).toContain("#define LED_ACESO HIGH");
    expect(texto).toContain("#pragma once");
    // Reescrever por cima do próprio resultado também funciona.
    expect(lerConfig(gerarConfig(texto, { ...valores, PINO_BOTAO: 27 })).PINO_BOTAO).toBe(27);
  });

  it("mantém o fim de linha do Windows e acusa campo que o modelo não tem", () => {
    const windows = MODELO.replace(/\r?\n/g, "\r\n");
    const texto = gerarConfig(windows, { PINO_LED: 4 });
    expect(texto).toContain("#define PINO_LED 4\r\n");
    expect(() => gerarConfig(MODELO, { OUTRO: "x" })).toThrow("OUTRO");
  });

  it("o exemplo do repositório traz todos os campos, sem token de verdade", () => {
    const lido = lerConfig(MODELO);
    expect(Object.keys(lido).sort()).toEqual(Object.keys(valores).sort());
    expect(tokenTemFormato(lido.TOKEN_DO_BOTAO as string)).toBe(false);
    expect(tokenTemFormato(TOKEN)).toBe(true);
  });
});

describe("placa com vários botões (caixa de botões)", () => {
  const botoes = [
    { pino: 13, apertado: "BAIXO" as const, token: TOKEN },
    { pino: 35, apertado: "ALTO" as const, token: TOKEN },
  ];

  it("acrescenta a linha BOTOES, lê de volta igual, troca e tira", () => {
    expect(lerBotoes(MODELO)).toEqual([]);
    const texto = gravarBotoes(MODELO, botoes);
    expect(texto).toContain(`#define BOTOES {13, LOW, "${TOKEN}"}, {35, HIGH, "${TOKEN}"}`);
    expect(lerBotoes(texto)).toEqual(botoes);
    // Os outros campos continuam lá.
    expect(lerConfig(texto)).toEqual(lerConfig(MODELO));
    expect(lerBotoes(gravarBotoes(texto, [botoes[1]]))).toEqual([botoes[1]]);
    expect(gravarBotoes(texto, [])).not.toMatch(/^#define BOTOES/m);
    expect(gravarBotoes(MODELO, [])).toBe(MODELO);
  });

  it("mantém o fim de linha do Windows", () => {
    const windows = MODELO.replace(/\r?\n/g, "\r\n");
    const texto = gravarBotoes(windows, botoes);
    expect(texto.replace(/\r\n/g, "")).not.toContain("\n");
    expect(lerBotoes(texto)).toEqual(botoes);
  });

  it("recusa pino repetido e LED no pino de um botão; 34 a 39 só na caixa, com aviso", () => {
    expect(conferirPinos([13, 12, 13], 2)).toContain("pino 13");
    expect(conferirPinos([13, 12], 12)).toContain("LED");
    expect(conferirPinos([13, 12], 2)).toBeNull();
    expect(conferirPino("35", "botao_da_caixa")).toMatchObject({ pino: 35, aviso: expect.any(String) });
    expect(conferirPino("35", "botao")).toHaveProperty("erro");
  });
});

describe("o que a pessoa digita", () => {
  it("endereço sem caminho; localhost não serve para a placa", () => {
    expect(conferirEndereco(" https://aqua-marine-ivory.vercel.app/api/pulsos ")).toEqual({
      url: "https://aqua-marine-ivory.vercel.app",
    });
    expect(conferirEndereco("http://192.168.0.10:3000/")).toEqual({ url: "http://192.168.0.10:3000" });
    for (const ruim of ["aqua-marine-ivory.vercel.app", "ftp://x", "http://localhost:3000", "http://127.0.0.1", ""]) {
      expect(conferirEndereco(ruim).erro).toBeTruthy();
    }
  });

  it("pinos que não funcionam são recusados", () => {
    expect(conferirPino("27", "botao")).toEqual({ pino: 27 });
    expect(conferirPino("0", "botao")).toEqual({ pino: 0 });
    for (const ruim of ["6", "11", "20", "24", "28", "31", "34", "39", "40", "-1", "D27", ""]) {
      expect(conferirPino(ruim, "botao").erro).toBeTruthy();
    }
  });
});

describe("bypass da Vercel", () => {
  it("só se pergunta (e se manda) para um Preview", () => {
    expect(ehPreview("https://aqua-marine-git-scrum-21-x.vercel.app")).toBe(true);
    expect(ehPreview(SERVIDOR_PADRAO)).toBe(false);
    expect(ehPreview("http://192.168.0.10:3000")).toBe(false);
    expect(ehPreview("https://exemplo.com.br")).toBe(false);
  });
});

describe("resposta do sinal de vida", () => {
  const botao = (mesa: number | null, mesaPronta: boolean) =>
    explicarResposta(200, JSON.stringify({ ok: true, botao: { nome: "Mesa 1", mesa, mesaPronta } }));

  it("diz se a mesa vai contar", () => {
    expect(botao(1, true)).toMatchObject({ ok: true });
    expect(botao(1, true).linhas.join(" ")).toContain("vai contar");
    expect(botao(1, false).linhas.join(" ")).toContain("sem operadora ou sem tamanho");
    expect(botao(null, false).linhas.join(" ")).toContain("Sem mesa");
  });

  it("explica cada recusa", () => {
    const frase = (status: number, texto: string) => {
      const r = explicarResposta(status, texto);
      expect(r.ok).toBe(false);
      return r.linhas.join(" ");
    };
    for (const erro of ["token_invalido", "token_antigo", "botao_desativado"]) {
      expect(frase(401, JSON.stringify({ erro }))).toContain(erro);
    }
    expect(frase(401, '{"error":{"message":"Protected"}}')).toContain("Vercel");
    expect(frase(503, '{"erro":"servidor_sem_segredo"}')).toContain("ESP32_PULSO_SEGREDO");
    expect(frase(404, "<html>")).toContain("/api/pulsos");
    expect(frase(308, "")).toContain("redireciona");
    expect(frase(500, "")).toContain("500");
    expect(frase(200, "<html>")).toContain("200");
  });
});
