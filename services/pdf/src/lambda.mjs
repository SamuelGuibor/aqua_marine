// A Lambda (SCRUM-83): recebe o evento da Function URL (formato 2.0), passa à lógica de `app.mjs` e devolve a resposta.
// O PDF volta em base64 (a Function URL entrega binário assim; o limite da resposta é de 6 MB).
import { criarApp } from "./app.mjs";
import { lerConfig } from "./config.mjs";
import { gerarPdfComChromium } from "./pdf.mjs";

// Fora do handler: a Lambda reaproveita entre chamadas "quentes".
const app = criarApp({
  config: lerConfig(),
  gerarPdf: (pedido) => gerarPdfComChromium(pedido),
  registrar: (linha) => console.log(linha),
});

/** O corpo do evento em texto (a Function URL manda em base64 quando o conteúdo é binário). */
export function corpoDoEvento(evento) {
  if (!evento.body) return "";
  return evento.isBase64Encoded ? Buffer.from(evento.body, "base64").toString("utf8") : evento.body;
}

export function paraRespostaDaFunctionUrl({ status, cabecalhos, corpo }) {
  const binario = Buffer.isBuffer(corpo) || corpo instanceof Uint8Array;
  return {
    statusCode: status,
    headers: cabecalhos,
    body: binario ? Buffer.from(corpo).toString("base64") : corpo,
    isBase64Encoded: binario,
  };
}

export async function handler(evento) {
  const resposta = await app.tratar({
    metodo: evento.requestContext?.http?.method ?? "GET",
    caminho: evento.rawPath ?? "/",
    // A Function URL entrega os cabeçalhos em minúsculas.
    autorizacao: evento.headers?.authorization,
    corpoTexto: corpoDoEvento(evento),
  });
  return paraRespostaDaFunctionUrl(resposta);
}
