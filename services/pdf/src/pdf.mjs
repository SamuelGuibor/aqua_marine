// Abre a página de impressão no Chromium e devolve o PDF (SCRUM-83). A4 retrato, fundo impresso, rodapé do Chromium com
// "página N de M" em todas as páginas. Um navegador novo por pedido (a Lambda atende um pedido por vez e o navegador
// fechado não deixa lixo entre uma chamada e outra).
import puppeteer from "puppeteer-core";

import { ErroDaPagina, ErroDeTempo } from "./app.mjs";
import { origemDe } from "./endereco.mjs";
import { CABECALHO_VAZIO, rodapeHtml } from "./rodape.mjs";

// Tempos somados ficam abaixo dos 60 s da Lambda (subir o Chromium frio leva uns 3 a 6 s).
const TEMPO_DA_PAGINA_MS = 25_000;
const TEMPO_DA_FOLHA_MS = 10_000;
/** A4 a 96 dpi. */
const VISAO = { width: 794, height: 1123, deviceScaleFactor: 1 };
const MARGEM = { top: "14mm", right: "12mm", bottom: "18mm", left: "12mm" };

/**
 * Na Lambda: o Chromium do `@sparticuz/chromium`. No computador de quem desenvolve: `CHROME_PATH` aponta para um
 * Chrome/Chromium instalado (ex.: o do Playwright).
 */
async function dadosDoNavegador(env) {
  if (env.CHROME_PATH) {
    return { executablePath: env.CHROME_PATH, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"], headless: true };
  }
  const { default: chromium } = await import("@sparticuz/chromium");
  return { executablePath: await chromium.executablePath(), args: chromium.args, headless: "shell" };
}

const ehTempo = (e) => e?.name === "TimeoutError";

/** @param {{ url: string, rodape: string }} pedido */
export async function gerarPdfComChromium({ url, rodape }, { env = process.env } = {}) {
  const origem = origemDe(url);
  const navegador = await puppeteer.launch({ ...(await dadosDoNavegador(env)), defaultViewport: VISAO });
  try {
    const pagina = await navegador.newPage();
    // Só o próprio app: qualquer pedido da página para outro domínio (imagem, script, fonte) é cortado.
    await pagina.setRequestInterception(true);
    pagina.on("request", (pedido) => {
      const alvo = pedido.url();
      const seguro = alvo.startsWith("data:") || alvo.startsWith("blob:") || alvo === "about:blank" || origemDe(alvo) === origem;
      if (seguro) pedido.continue();
      else pedido.abort("blockedbyclient");
    });
    await pagina.emulateMediaType("print");

    const resposta = await pagina.goto(url, { waitUntil: "networkidle0", timeout: TEMPO_DA_PAGINA_MS });
    if (!resposta || !resposta.ok()) throw new ErroDaPagina(resposta ? resposta.status() : 0);
    // A folha chega em streaming: espera aparecer, e as fontes carregarem, antes de imprimir.
    await pagina.waitForSelector('[data-folha="impressao"]', { timeout: TEMPO_DA_FOLHA_MS });
    await pagina.evaluate(() => document.fonts.ready);

    const pdf = await pagina.pdf({
      format: "A4",
      landscape: false,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: CABECALHO_VAZIO,
      footerTemplate: rodapeHtml(rodape),
      margin: MARGEM,
    });
    return Buffer.from(pdf);
  } catch (e) {
    if (ehTempo(e)) throw new ErroDeTempo();
    throw e;
  } finally {
    await navegador.close().catch(() => undefined);
  }
}
