// SCRUM-41 CA3: o QR do painel, lido por um leitor comum (jsQR), devolve exatamente o ID.
import jsQR from "jsqr";
import { describe, expect, it } from "vitest";

import { qrsDosTablets, svgDoQr } from "./qr";

/** Desenha o SVG do `qrcode` (traços horizontais de 1 módulo) numa imagem RGBA, 8 px por módulo. */
function rasterizar(svg: string) {
  const lado = Number(/viewBox="0 0 (\d+) \d+"/.exec(svg)?.[1]);
  const caminho = /<path stroke="[^"]+" d="([^"]+)"/.exec(svg)?.[1] ?? "";
  const escala = 8;
  const largura = lado * escala;
  const dados = new Uint8ClampedArray(largura * largura * 4).fill(255);
  let x = 0;
  let y = 0;
  for (const [, cmd, a, b] of caminho.matchAll(/([Mmh])(-?[\d.]+)(?: (-?[\d.]+))?/g)) {
    if (cmd === "M") {
      x = Number(a);
      y = Math.floor(Number(b));
    } else if (cmd === "m") {
      x += Number(a);
    } else {
      for (let c = x; c < x + Number(a); c++) {
        for (let py = y * escala; py < (y + 1) * escala; py++) {
          for (let px = c * escala; px < (c + 1) * escala; px++) {
            const i = (py * largura + px) * 4;
            dados[i] = dados[i + 1] = dados[i + 2] = 0;
          }
        }
      }
      x += Number(a);
    }
  }
  return { dados, largura };
}

describe("QR do ID do tablet", () => {
  it.each(["TAB-MONT-01", "TAB-INJE-02", "TAB-TEST-128"])("lê %s de volta", async (codigo) => {
    const svg = await svgDoQr(codigo);
    expect(svg.startsWith("<svg")).toBe(true);
    const { dados, largura } = rasterizar(svg);
    expect(jsQR(dados, largura, largura)?.data).toBe(codigo);
  });

  it("gera um SVG por tablet", async () => {
    const qrs = await qrsDosTablets([
      { id: "a", codigo: "TAB-MONT-01" },
      { id: "b", codigo: "TAB-INJE-02" },
    ]);
    expect(Object.keys(qrs)).toEqual(["a", "b"]);
    expect(qrs.a).not.toBe(qrs.b);
  });
});
