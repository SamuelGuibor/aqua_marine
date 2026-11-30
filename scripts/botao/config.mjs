// O que o `preparar.mjs` decide sem tocar em rede, USB ou teclado: o include/config.h do firmware, a conferência
// do que a pessoa digitou e o que cada resposta do sistema quer dizer. Puro, para o teste conferir.

export const SERVIDOR_PADRAO = "https://aqua-marine-ivory.vercel.app";

const TEXTOS = ["WIFI_NOME", "WIFI_SENHA", "SERVIDOR_URL", "TOKEN_DO_BOTAO", "VERCEL_BYPASS"];
const NUMEROS = ["PINO_BOTAO", "PINO_LED"];

/** `a"b\c` → `"a\"b\\c"` (texto de C). */
export const textoEmC = (valor) => `"${String(valor).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

const deC = (valor) => valor.replace(/\\(["\\])/g, "$1");

/**
 * Os campos de um config.h; o que não estiver lá fica de fora.
 * @returns {Record<string, string | number>}
 */
export function lerConfig(texto) {
  /** @type {Record<string, string | number>} */
  const valores = {};
  for (const nome of TEXTOS) {
    const achado = new RegExp(`^[ \\t]*#define[ \\t]+${nome}[ \\t]+"((?:\\\\.|[^"\\\\])*)"`, "m").exec(texto);
    if (achado) valores[nome] = deC(achado[1]);
  }
  for (const nome of NUMEROS) {
    const achado = new RegExp(`^[ \\t]*#define[ \\t]+${nome}[ \\t]+(\\d+)`, "m").exec(texto);
    if (achado) valores[nome] = Number(achado[1]);
  }
  return valores;
}

const LINHA_BOTOES = /^[ \t]*#define[ \t]+BOTOES[ \t]+(.*?)(\r?)$/m;

/**
 * Os botões de uma placa com vários (a linha `#define BOTOES` do config.h); vazio quando a placa tem um só.
 * @returns {{ pino: number, apertado: "BAIXO" | "ALTO", token: string }[]}
 */
export function lerBotoes(texto) {
  const linha = LINHA_BOTOES.exec(texto);
  if (!linha) return [];
  return [...linha[1].matchAll(/\{\s*(\d+)\s*,\s*(LOW|HIGH)\s*,\s*"((?:\\.|[^"\\])*)"\s*\}/g)].map((b) => ({
    pino: Number(b[1]),
    apertado: b[2] === "LOW" ? "BAIXO" : "ALTO",
    token: deC(b[3]),
  }));
}

/** O config.h com a linha `#define BOTOES` trocada, acrescentada ou (lista vazia) tirada. */
export function gravarBotoes(texto, botoes) {
  const fim = texto.includes("\r\n") ? "\r\n" : "\n";
  const itens = botoes.map((b) => `{${b.pino}, ${b.apertado === "ALTO" ? "HIGH" : "LOW"}, ${textoEmC(b.token)}}`);
  const linha = `#define BOTOES ${itens.join(", ")}`;
  if (LINHA_BOTOES.test(texto)) {
    // Função no lugar de texto: token não tem "$", mas a regra é a mesma dos outros campos.
    if (botoes.length > 0) return texto.replace(LINHA_BOTOES, (_, __, cr) => `${linha}${cr}`);
    return texto.replace(new RegExp(`${LINHA_BOTOES.source}\\n?`, "m"), "");
  }
  if (botoes.length === 0) return texto;
  return `${texto.replace(/(\r?\n)*$/, "")}${fim}${fim}// Vários botões nesta placa: pino, nível com o botão apertado e token de cada um.${fim}${linha}${fim}`;
}

/** Pinos repetidos entre os botões, ou iguais ao do LED; `null` quando está certo. */
export function conferirPinos(pinosDosBotoes, pinoDoLed) {
  const repetido = pinosDosBotoes.find((p, i) => pinosDosBotoes.indexOf(p) !== i);
  if (repetido !== undefined) return `O pino ${repetido} está em dois botões: cada botão tem o seu pino.`;
  if (pinosDosBotoes.includes(pinoDoLed)) {
    return `O pino ${pinoDoLed} é de um botão: o LED no mesmo pino faz a placa contar apertos sozinha.`;
  }
  return null;
}

/** O modelo (config.example.h) com os valores no lugar dos de exemplo. */
export function gerarConfig(modelo, valores) {
  let texto = modelo;
  for (const [nome, valor] of Object.entries(valores)) {
    const linha = new RegExp(`^([ \\t]*#define[ \\t]+${nome}[ \\t]+).*?(\\r?)$`, "m");
    if (!linha.test(texto)) throw new Error(`O modelo não tem o campo ${nome}.`);
    const escrito = NUMEROS.includes(nome) ? String(valor) : textoEmC(valor);
    // Função no lugar de texto: senha com "$" não vira referência.
    texto = texto.replace(linha, (_, inicio, fim) => `${inicio}${escrito}${fim}`);
  }
  return texto;
}

/** Endereço sem caminho e sem barra no fim; `erro` quando não serve. */
export function conferirEndereco(digitado) {
  let url;
  try {
    url = new URL(String(digitado).trim());
  } catch {
    return { erro: "O endereço tem que começar com https:// (ou http:// no teste em rede local)." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { erro: "O endereço tem que começar com https:// (ou http:// no teste em rede local)." };
  }
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    return { erro: '"localhost" é o próprio botão. Use o IP do computador na rede (ex.: http://192.168.0.10:3000).' };
  }
  return { url: url.origin };
}

/** Um endereço de Preview: outro `.vercel.app` que não o de produção. */
export const ehPreview = (url) => url !== SERVIDOR_PADRAO && new URL(url).hostname.endsWith(".vercel.app");

export const tokenTemFormato = (token) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[1-9]\d{0,8}\.[A-Za-z0-9_-]{43}$/.test(token);

/** Pino do botão ou do LED no ESP32 DevKit; `erro` para os que não funcionam. */
export function conferirPino(digitado, uso) {
  const texto = String(digitado).trim();
  const pino = /^\d{1,2}$/.test(texto) ? Number(texto) : -1;
  if (pino < 0 || pino > 39) return { erro: "O pino é um número de 0 a 39." };
  if ([20, 24, 28, 29, 30, 31].includes(pino)) return { erro: "Este pino não existe na placa: escolha outro." };
  if (pino >= 6 && pino <= 11) return { erro: "Os pinos 6 a 11 são da memória da placa: escolha outro." };
  // Na caixa de botões o resistor pode estar na fiação: aí estes pinos servem.
  if (pino >= 34 && uso === "botao_da_caixa") {
    return { pino, aviso: "Os pinos 34 a 39 não têm o resistor interno: só funciona se a fiação tiver o resistor." };
  }
  if (pino >= 34) {
    return {
      erro:
        uso === "botao"
          ? "Os pinos 34 a 39 não têm o resistor interno: o botão não funciona neles."
          : "Os pinos 34 a 39 só leem: não acendem o LED.",
    };
  }
  return { pino };
}

const MOTIVOS = {
  token_invalido:
    "o token foi colado errado, ou o ESP32_PULSO_SEGREDO do servidor é diferente do que gerou o token.",
  token_antigo: "geraram um token novo para este botão no Admin. Use o novo.",
  botao_desativado: "o botão está desativado no Admin. Reative.",
};

/** O que a resposta do sinal de vida quer dizer. */
export function explicarResposta(status, texto) {
  let corpo = null;
  try {
    corpo = JSON.parse(texto);
  } catch {
    // Resposta que não é do sistema (página de erro, proteção da Vercel).
  }
  if (status === 200 && corpo?.ok && corpo.botao) {
    const { nome, mesa, mesaPronta } = corpo.botao;
    const naMesa =
      mesa === null
        ? 'ATENÇÃO: o botão está "Sem mesa". Os apertos não contam: escolha a mesa no Admin.'
        : mesaPronta
          ? `Mesa ${mesa} pronta: cada aperto vai contar uma placa.`
          : `ATENÇÃO: a mesa ${mesa} está sem operadora ou sem tamanho. Os apertos não contam: configure em Montagem › Mesas.`;
    return { ok: true, linhas: [`O sistema aceitou o token do botão "${nome}".`, naMesa] };
  }
  const falha = (...linhas) => ({ ok: false, linhas });
  if (status === 401 && typeof corpo?.erro === "string") {
    return falha(`Token recusado (${corpo.erro}): ${MOTIVOS[corpo.erro] ?? "confira o token."}`);
  }
  if (status === 401 || status === 403) {
    return falha(
      "Recusado antes de chegar no sistema: o endereço é de um Preview protegido pela Vercel.",
      "Use o endereço de produção, ou preencha o VERCEL_BYPASS.",
    );
  }
  if (status === 503) {
    return falha(
      "O servidor está sem o ESP32_PULSO_SEGREDO (ou ele tem menos de 32 caracteres).",
      "Cadastre na Vercel (Settings › Environment Variables › Production), faça Redeploy e gere o token de novo.",
    );
  }
  if (status === 404) return falha("Este endereço não tem /api/pulsos: confira o endereço e se o deploy terminou.");
  if (status >= 300 && status < 400) return falha("O endereço redireciona: confira se é https://.");
  return falha(`O servidor respondeu ${status}. Tente de novo em um minuto.`);
}
