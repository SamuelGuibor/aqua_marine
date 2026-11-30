// Simulador de botão ESP32 (SCRUM-91): testa o endereço, o token e a contagem sem a placa.
//   $env:BOTAO_TOKEN = "<token do Admin>"
//   node scripts/botao/simular.mjs --url https://... --apertos 3 --confirmar
// Os apertos gravam no banco real. Nunca imprime o token.
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as esperar } from "node:timers/promises";

import { AJUDA, emLotes, lerArgumentos, montarPulsos } from "./protocolo.mjs";

function sair(mensagem) {
  console.error(mensagem);
  process.exit(1);
}

let o;
try {
  o = lerArgumentos(process.argv.slice(2));
} catch (erro) {
  sair(`${erro.message}\n\n${AJUDA}`);
}
if (o.ajuda) {
  console.log(AJUDA);
  process.exit(0);
}

const token = (o.tokenArquivo ? readFileSync(o.tokenArquivo, "utf8") : (process.env.BOTAO_TOKEN ?? "")).trim();
if (!token) sair(`Falta o token: defina BOTAO_TOKEN ou use --token-arquivo.\n\n${AJUDA}`);

async function postar(caminho, corpo) {
  const bypass = process.env.VERCEL_BYPASS;
  let resposta;
  try {
    resposta = await fetch(`${o.url}${caminho}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(bypass ? { "x-vercel-protection-bypass": bypass } : {}),
      },
      body: JSON.stringify(corpo),
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (erro) {
    sair(`Sem resposta de ${o.url}${caminho}: ${erro.cause?.message ?? erro.message}`);
  }
  const texto = await resposta.text();
  console.log(`POST ${caminho} → ${resposta.status} ${texto.startsWith("{") ? texto : "(resposta que não é do sistema)"}`);
  if (resposta.status === 401 && !texto.startsWith("{")) {
    console.log("401 que não veio do sistema: Preview protegido pela Vercel? Defina VERCEL_BYPASS.");
  }
  return resposta.status;
}

const status = await postar("/api/pulsos/heartbeat", { firmware: "simulador", rssi: -50 });
if (status !== 200) process.exit(1);
if (!o.apertos) {
  console.log("Sinal de vida aceito. Para mandar apertos: --apertos <n> --confirmar.");
  process.exit(0);
}
if (!o.confirmar) {
  sair(
    `Não mandei os ${o.apertos} aperto(s): eles contam na produção real do dia (mesa com operadora e tamanho). ` +
      "Repita com --confirmar.",
  );
}

// Como o ESP32: um número sorteado por "ligação" e a sequência a partir de 1.
const bootId = randomInt(0, 2 ** 32);
const relogio = () => performance.now();
const feitos = [];
let ultimaChamada = null;

const enviar = async (apertos) => {
  ultimaChamada = montarPulsos(bootId, apertos, relogio());
  if ((await postar("/api/pulsos", ultimaChamada)) !== 200) process.exit(1);
};

console.log(`Ligação ${bootId}: ${o.apertos} aperto(s), um a cada ${o.intervalo} ms${o.semRede ? ", sem rede" : ""}.`);
for (let seq = 1; seq <= o.apertos; seq++) {
  if (seq > 1) await esperar(o.intervalo);
  const aperto = { seq, em: relogio(), anterior: feitos.at(-1)?.em };
  feitos.push(aperto);
  if (o.semRede) console.log(`aperto ${seq} guardado`);
  else await enviar([aperto]);
}
if (o.semRede) {
  console.log("A rede voltou: mandando o que estava guardado.");
  for (const lote of emLotes(feitos)) await enviar(lote);
}
if (o.repetir && ultimaChamada) {
  console.log("Repetindo a última chamada (como quando a resposta se perde):");
  await postar("/api/pulsos", ultimaChamada);
}
