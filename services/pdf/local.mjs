// Servidor local do serviço de PDF (SCRUM-83), para testar no computador sem AWS: a mesma lógica da Lambda, via HTTP.
//
//   PDF_SERVICE_TOKEN=<16+ caracteres> ORIGENS_PERMITIDAS=http://localhost:3083 PERMITIR_HTTP_LOCAL=1 \
//   CHROME_PATH=<caminho do Chrome/Chromium> node local.mjs          (porta 8787, ou PORT)
import { createServer } from "node:http";

import { criarApp } from "./src/app.mjs";
import { lerConfig } from "./src/config.mjs";
import { gerarPdfComChromium } from "./src/pdf.mjs";

const app = criarApp({
  config: lerConfig(),
  gerarPdf: (pedido) => gerarPdfComChromium(pedido),
  registrar: (linha) => console.log(linha),
});

const servidor = createServer(async (req, res) => {
  const partes = [];
  for await (const pedaco of req) partes.push(pedaco);
  const url = new URL(req.url ?? "/", "http://local");
  const resposta = await app.tratar({
    metodo: req.method ?? "GET",
    caminho: url.pathname,
    autorizacao: req.headers.authorization,
    corpoTexto: Buffer.concat(partes).toString("utf8"),
  });
  res.writeHead(resposta.status, resposta.cabecalhos);
  res.end(resposta.corpo);
});

const porta = Number(process.env.PORT ?? 8787);
servidor.listen(porta, () => console.log(`Serviço de PDF local em http://localhost:${porta}`));
