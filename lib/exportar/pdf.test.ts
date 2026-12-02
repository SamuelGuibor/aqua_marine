import { describe, expect, it } from "vitest";

import { origemDoApp, urlDeImpressao } from "./origem-app";
import { configDoPdf, FalhaDoPdf, gerarPdfPeloServico } from "./pdf";

const TOKEN = "segredo-do-servico-123456";
const config = { url: "https://abc.lambda-url.sa-east-1.on.aws/", token: TOKEN };
const pedido = { url: "https://app.exemplo.com/relatorio/mensal?t=x", rodape: "Gerado em 02/12/2026 às 09:00" };
const PDF = new TextEncoder().encode("%PDF-1.7\n...");

const resposta = (corpo: BodyInit | null, status = 200) => new Response(corpo, { status });
const fetchDe = (fn: (url: string, init: RequestInit) => Promise<Response>) =>
  ((u: string, i: RequestInit) => fn(u, i)) as unknown as typeof fetch;

describe("configDoPdf", () => {
  it("precisa do endereço e do token", () => {
    expect(configDoPdf({ PDF_SERVICE_URL: "https://x.on.aws/", PDF_SERVICE_TOKEN: "t" })).toEqual({ url: "https://x.on.aws/", token: "t" });
    expect(configDoPdf({ PDF_SERVICE_URL: "https://x.on.aws/" })).toBeNull();
    expect(configDoPdf({ PDF_SERVICE_TOKEN: "t" })).toBeNull();
  });

  it("http só para serviço local", () => {
    expect(configDoPdf({ PDF_SERVICE_URL: "http://localhost:8787", PDF_SERVICE_TOKEN: "t" })).not.toBeNull();
    expect(configDoPdf({ PDF_SERVICE_URL: "http://exemplo.com", PDF_SERVICE_TOKEN: "t" })).toBeNull();
    expect(configDoPdf({ PDF_SERVICE_URL: "não é url", PDF_SERVICE_TOKEN: "t" })).toBeNull();
  });
});

describe("gerarPdfPeloServico", () => {
  it("manda o endereço e o rodapé, com o token no cabeçalho, e devolve o PDF", async () => {
    let visto: { url: string; init: RequestInit } | null = null;
    const bytes = await gerarPdfPeloServico(pedido, {
      config,
      fetcher: fetchDe(async (url, init) => {
        visto = { url, init };
        return resposta(PDF);
      }),
    });
    expect(bytes).toEqual(PDF);
    const chamada = visto as unknown as { url: string; init: RequestInit };
    expect(chamada.url).toBe(config.url);
    expect(chamada.init.method).toBe("POST");
    expect((chamada.init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(chamada.init.body as string)).toEqual(pedido);
  });

  it("sem configuração falha sem chamar a rede", async () => {
    let chamadas = 0;
    const erro = await gerarPdfPeloServico(pedido, {
      config: null,
      fetcher: fetchDe(async () => {
        chamadas++;
        return resposta(PDF);
      }),
    }).catch((e) => e);
    expect(erro).toBeInstanceOf(FalhaDoPdf);
    expect(erro.motivo).toBe("nao_configurado");
    expect(chamadas).toBe(0);
  });

  it("classifica as falhas e nunca põe o token na mensagem", async () => {
    const casos: [() => Promise<Response>, string][] = [
      [async () => resposta("não", 401), "recusado"],
      [async () => resposta("erro", 500), "servico"],
      [async () => resposta("<html>erro</html>", 200), "resposta_invalida"],
      [
        async () => {
          throw new TypeError("fetch failed");
        },
        "sem_rede",
      ],
      [
        async () => {
          throw Object.assign(new Error("tempo"), { name: "TimeoutError" });
        },
        "tempo_esgotado",
      ],
    ];
    for (const [fn, motivo] of casos) {
      const erro = await gerarPdfPeloServico(pedido, { config, fetcher: fetchDe(fn) }).catch((e) => e);
      expect(erro).toBeInstanceOf(FalhaDoPdf);
      expect(erro.motivo).toBe(motivo);
      expect(erro.message).not.toContain(TOKEN);
    }
  });

  it("o limite é de verdade: serviço pendurado vira tempo esgotado", async () => {
    const pendurado = fetchDe(
      (_u, init) => new Promise((_r, rejeitar) => init.signal?.addEventListener("abort", () => rejeitar(init.signal?.reason))),
    );
    const t0 = Date.now();
    const erro = await gerarPdfPeloServico(pedido, { config, fetcher: pendurado, limiteMs: 50 }).catch((e) => e);
    expect(erro.motivo).toBe("tempo_esgotado");
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});

describe("origem do app e endereço de impressão", () => {
  it("APP_URL manda; sem ela, o domínio de produção da Vercel", () => {
    expect(origemDoApp({ APP_URL: "https://app.exemplo.com/" })).toBe("https://app.exemplo.com");
    expect(origemDoApp({ APP_URL: "https://app.exemplo.com", VERCEL_PROJECT_PRODUCTION_URL: "outro.vercel.app" })).toBe("https://app.exemplo.com");
    expect(origemDoApp({ VERCEL_PROJECT_PRODUCTION_URL: "aqua-marine.vercel.app" })).toBe("https://aqua-marine.vercel.app");
    expect(origemDoApp({})).toBeNull();
    expect(origemDoApp({ APP_URL: "javascript:alert(1)" })).toBeNull();
  });

  it("monta /relatorio/<tipo>?t=<token> com o token codificado", () => {
    expect(urlDeImpressao("https://app.exemplo.com", "mensal", "a.b_c-d")).toBe("https://app.exemplo.com/relatorio/mensal?t=a.b_c-d");
    expect(urlDeImpressao("https://app.exemplo.com", "mensal", "a&b=c")).toBe("https://app.exemplo.com/relatorio/mensal?t=a%26b%3Dc");
  });
});
