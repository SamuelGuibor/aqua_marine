import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { corpoDoEvento, paraRespostaDaFunctionUrl } from "../src/lambda.mjs";
import { CABECALHO_VAZIO, escaparHtml, rodapeHtml } from "../src/rodape.mjs";

describe("rodapé do PDF", () => {
  it("leva o texto, a página e o total do próprio Chromium (CA7: em todas as páginas)", () => {
    const html = rodapeHtml("Gerado em 02/12/2026 às 09:49");
    assert.match(html, /Gerado em 02\/12\/2026 às 09:49 · página <span class="pageNumber"><\/span> de <span class="totalPages"><\/span>/);
    assert.match(html, /font-size:\s*8px/);
  });

  it("escapa HTML do texto (não deixa o pedido injetar marcação no rodapé)", () => {
    assert.equal(escaparHtml(`<img src=x onerror="a()"> & '`), "&lt;img src=x onerror=&quot;a()&quot;&gt; &amp; &#39;");
    assert.ok(!rodapeHtml("<script>alert(1)</script>").includes("<script>"));
  });

  it("o cabeçalho é vazio", () => {
    assert.equal(CABECALHO_VAZIO, "<div></div>");
  });
});

describe("adaptador da Function URL", () => {
  it("lê o corpo em texto ou em base64", () => {
    assert.equal(corpoDoEvento({}), "");
    assert.equal(corpoDoEvento({ body: '{"a":1}' }), '{"a":1}');
    assert.equal(corpoDoEvento({ body: Buffer.from('{"a":2}').toString("base64"), isBase64Encoded: true }), '{"a":2}');
  });

  it("devolve o PDF em base64 e o JSON como texto", () => {
    const pdf = Buffer.from("%PDF-1.7 teste");
    const a = paraRespostaDaFunctionUrl({ status: 200, cabecalhos: { "content-type": "application/pdf" }, corpo: pdf });
    assert.equal(a.statusCode, 200);
    assert.equal(a.isBase64Encoded, true);
    assert.deepEqual(Buffer.from(a.body, "base64"), pdf);
    const b = paraRespostaDaFunctionUrl({ status: 401, cabecalhos: {}, corpo: '{"erro":"nao_autorizado"}' });
    assert.equal(b.isBase64Encoded, false);
    assert.equal(b.body, '{"erro":"nao_autorizado"}');
  });
});
