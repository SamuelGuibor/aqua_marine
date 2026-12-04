import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { criarApp, ErroDaPagina, ErroDeTempo } from "../src/app.mjs";
import { lerConfig } from "../src/config.mjs";

const TOKEN = "token-do-servico-de-pdf-123456";
const ORIGEM = "https://aquapulse.exemplo.com";
const URL_BOA = `${ORIGEM}/relatorio/mensal?t=abc.def`;
const PDF = Buffer.from("%PDF-1.7 teste");

const config = lerConfig({ PDF_SERVICE_TOKEN: TOKEN, ORIGENS_PERMITIDAS: ORIGEM });

function novoApp({ gerarPdf, cfg = config } = {}) {
  const chamadas = [];
  const logs = [];
  const app = criarApp({
    config: cfg,
    gerarPdf:
      gerarPdf ??
      (async (pedido) => {
        chamadas.push(pedido);
        return PDF;
      }),
    registrar: (l) => logs.push(l),
  });
  return { app, chamadas, logs };
}

// `autorizacao: undefined` quer dizer "sem cabeçalho" (por isso não é um valor padrão de parâmetro).
const pedir = (app, opcoes = {}) => {
  const { corpo, metodo = "POST", caminho = "/" } = opcoes;
  const autorizacao = "autorizacao" in opcoes ? opcoes.autorizacao : `Bearer ${TOKEN}`;
  return app.tratar({ metodo, caminho, autorizacao, corpoTexto: corpo === undefined ? undefined : typeof corpo === "string" ? corpo : JSON.stringify(corpo) });
};
const corpoBom = { url: URL_BOA, rodape: "Gerado em 02/12/2026 às 09:49" };

describe("rota de saúde (CA6)", () => {
  it("responde 200 sem token quando o serviço está configurado", async () => {
    const { app } = novoApp();
    const r = await app.tratar({ metodo: "GET", caminho: "/saude" });
    assert.equal(r.status, 200);
    assert.deepEqual(JSON.parse(r.corpo), { ok: true });
  });

  it("responde 503 se faltar o token ou as origens (o monitor percebe)", async () => {
    for (const env of [{ ORIGENS_PERMITIDAS: ORIGEM }, { PDF_SERVICE_TOKEN: TOKEN }, { PDF_SERVICE_TOKEN: "curto", ORIGENS_PERMITIDAS: ORIGEM }]) {
      const { app } = novoApp({ cfg: lerConfig(env) });
      const r = await app.tratar({ metodo: "GET", caminho: "/saude" });
      assert.equal(r.status, 503);
    }
  });

  it("não aceita POST na saúde", async () => {
    const { app } = novoApp();
    assert.equal((await app.tratar({ metodo: "POST", caminho: "/saude" })).status, 405);
  });
});

describe("autenticação (CA3)", () => {
  it("sem cabeçalho, com token errado ou com outro esquema: 401 e nenhum PDF pedido", async () => {
    const { app, chamadas } = novoApp();
    for (const autorizacao of [undefined, "", "Bearer", "Bearer errado", `Basic ${TOKEN}`, TOKEN, `Bearer ${TOKEN}x`, `bearer ${TOKEN}`]) {
      const r = await pedir(app, { corpo: corpoBom, autorizacao });
      assert.equal(r.status, 401, String(autorizacao));
    }
    assert.equal(chamadas.length, 0);
  });

  it("o 401 vem antes de olhar o corpo (corpo ruim sem token não revela nada)", async () => {
    const { app } = novoApp();
    assert.equal((await pedir(app, { corpo: "não é json", autorizacao: undefined })).status, 401);
  });

  it("sem token configurado no serviço ninguém passa", async () => {
    const { app } = novoApp({ cfg: lerConfig({ ORIGENS_PERMITIDAS: ORIGEM }) });
    assert.equal((await pedir(app, { corpo: corpoBom, autorizacao: "Bearer " })).status, 503);
  });
});

describe("endereço e corpo (CA3)", () => {
  it("endereço que não é do app: 400", async () => {
    const { app, chamadas } = novoApp();
    const ruins = [
      "https://outro.com/relatorio/mensal?t=x",
      "https://aquapulse.exemplo.com.outro.com/relatorio/mensal",
      "https://aquapulse.exemplo.com@outro.com/relatorio/mensal",
      "https://user:senha@aquapulse.exemplo.com/relatorio/mensal",
      "http://aquapulse.exemplo.com/relatorio/mensal",
      "http://localhost:3000/relatorio/mensal",
      `${ORIGEM}/`,
      `${ORIGEM}/rh/desempenho`,
      `${ORIGEM}/relatorio/`,
      `${ORIGEM}/relatorio/mensal/outro`,
      `${ORIGEM}/relatorio/../admin`,
      `${ORIGEM}/relatorio/mensal#fragmento`,
      "file:///etc/passwd",
      "javascript:alert(1)",
      "http://169.254.169.254/latest/meta-data/",
      "não é url",
      "",
    ];
    for (const url of ruins) {
      const r = await pedir(app, { corpo: { ...corpoBom, url } });
      assert.equal(r.status, 400, url);
      assert.equal(JSON.parse(r.corpo).erro, "endereco_invalido", url);
    }
    assert.equal(chamadas.length, 0);
  });

  it("http só passa com a permissão de teste local E em localhost", async () => {
    const cfg = lerConfig({ PDF_SERVICE_TOKEN: TOKEN, ORIGENS_PERMITIDAS: "http://localhost:3083,http://exemplo.com", PERMITIR_HTTP_LOCAL: "1" });
    const { app, chamadas } = novoApp({ cfg });
    assert.equal((await pedir(app, { corpo: { ...corpoBom, url: "http://localhost:3083/relatorio/mensal?t=x" } })).status, 200);
    assert.equal((await pedir(app, { corpo: { ...corpoBom, url: "http://exemplo.com/relatorio/mensal?t=x" } })).status, 400);
    assert.equal(chamadas.length, 1);
    const { app: semPermissao } = novoApp({ cfg: lerConfig({ PDF_SERVICE_TOKEN: TOKEN, ORIGENS_PERMITIDAS: "http://localhost:3083" }) });
    assert.equal((await pedir(semPermissao, { corpo: { ...corpoBom, url: "http://localhost:3083/relatorio/mensal?t=x" } })).status, 400);
  });

  it("corpo que não é JSON, não é objeto ou sem rodapé: 400", async () => {
    const { app } = novoApp();
    for (const corpo of ["não é json", "null", "[]", "", { url: URL_BOA }, { url: URL_BOA, rodape: "" }, { url: URL_BOA, rodape: "x".repeat(201) }, { url: 1, rodape: "ok" }]) {
      const r = await pedir(app, { corpo });
      assert.equal(r.status, 400, JSON.stringify(corpo));
    }
  });
});

describe("gerar o PDF", () => {
  it("pedido bom: 200 application/pdf com o PDF e a URL e o rodapé repassados", async () => {
    const { app, chamadas } = novoApp();
    const r = await pedir(app, { corpo: corpoBom });
    assert.equal(r.status, 200);
    assert.equal(r.cabecalhos["content-type"], "application/pdf");
    assert.deepEqual(r.corpo, PDF);
    assert.deepEqual(chamadas, [{ url: URL_BOA, rodape: corpoBom.rodape }]);
  });

  it("falha do navegador vira 502, 504 ou 500, sem vazar a URL nem o token", async () => {
    const casos = [
      [new ErroDaPagina(401), 502],
      [new ErroDeTempo(), 504],
      [new Error(`quebrou em ${URL_BOA} com ${TOKEN}`), 500],
    ];
    for (const [erro, status] of casos) {
      const { app, logs } = novoApp({ gerarPdf: async () => Promise.reject(erro) });
      const r = await pedir(app, { corpo: corpoBom });
      assert.equal(r.status, status);
      const tudo = JSON.stringify(r) + logs.join("\n");
      assert.ok(!tudo.includes(TOKEN), "token vazou");
      assert.ok(!tudo.includes("t=abc.def"), "query da página vazou");
    }
  });
});

describe("rotas e registro", () => {
  it("caminho desconhecido 404; método errado 405", async () => {
    const { app } = novoApp();
    assert.equal((await app.tratar({ metodo: "GET", caminho: "/outra" })).status, 404);
    assert.equal((await app.tratar({ metodo: "GET", caminho: "/" })).status, 405);
  });

  it("o log leva método, caminho, status e tempo, nunca o token", async () => {
    const { app, logs } = novoApp();
    await pedir(app, { corpo: corpoBom });
    await pedir(app, { corpo: corpoBom, autorizacao: "Bearer errado" });
    assert.match(logs[0], /^POST \/ 200 \d+ms$/);
    assert.match(logs[1], /^POST \/ 401 \d+ms$/);
    assert.ok(!logs.join("\n").includes(TOKEN));
  });
});
