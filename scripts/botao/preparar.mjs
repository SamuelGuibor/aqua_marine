// Prepara e valida um botão ESP32 neste computador (SCRUM-91):
//   node scripts/botao/preparar.mjs
// Confere as ferramentas, escreve o include/config.h, testa o endereço e o token, compila, grava e abre o
// monitor serial. Só usa o Node: não precisa de `npm ci` nem de .env.local. Nunca imprime senha nem token.
// Passo a passo completo: docs/botao-primeiro-teste.md.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";

import {
  conferirEndereco,
  conferirPino,
  conferirPinos,
  ehPreview,
  explicarResposta,
  gerarConfig,
  gravarBotoes,
  lerBotoes,
  lerConfig,
  SERVIDOR_PADRAO,
  tokenTemFormato,
} from "./config.mjs";

const PASTA = fileURLToPath(new URL("../../firmware/botao-esp32/", import.meta.url));
const PASTA_DESCOBRIR = fileURLToPath(new URL("../../firmware/descobrir-fiacao/", import.meta.url));
const CONFIG = join(PASTA, "include", "config.h");
const MODELO = join(PASTA, "include", "config.example.h");
const WINDOWS = process.platform === "win32";

const AJUDA = `Prepara e valida o botão ESP32 neste computador.

  node scripts/botao/preparar.mjs              faz tudo, na ordem (comece por aqui)
  node scripts/botao/preparar.mjs conferir     ferramentas instaladas e portas USB
  node scripts/botao/preparar.mjs configurar   pergunta Wi-Fi, endereço e token e grava o include/config.h
  node scripts/botao/preparar.mjs testar       confere o endereço e o token com o sistema (sem a placa)
  node scripts/botao/preparar.mjs compilar     compila o firmware (sem a placa)
  node scripts/botao/preparar.mjs gravar       compila e grava na placa ligada no USB
  node scripts/botao/preparar.mjs monitor      mostra o que a placa está fazendo (Ctrl+C sai)
  node scripts/botao/preparar.mjs descobrir    caixa já montada: mostra o pino de cada botão ao apertar.
                                               Troca o programa da placa: depois rode "gravar" de novo`;

const titulo = (texto) => console.log(`\n=== ${texto} ===`);

// --- teclado ------------------------------------------------------------------

let teclado = null;
let escondendo = false;

function abrirTeclado() {
  if (teclado) return teclado;
  // O eco das teclas passa por aqui: some enquanto a pergunta é de senha.
  const eco = new Writable({
    write(pedaco, codificacao, pronto) {
      if (!escondendo) process.stdout.write(pedaco, codificacao);
      pronto();
    },
  });
  const rl = createInterface({
    input: process.stdin,
    output: eco,
    terminal: Boolean(process.stdin.isTTY),
    // Sem histórico: a seta para cima traria de volta, à vista, a senha ou o token digitados antes.
    historySize: 0,
  });
  rl.on("SIGINT", () => process.exit(130));
  teclado = { rl, linhas: rl[Symbol.asyncIterator]() };
  return teclado;
}

/** Antes de chamar o PlatformIO: o teclado passa a ser dele. */
function fecharTeclado() {
  teclado?.rl.close();
  teclado = null;
}

async function perguntar(pergunta, { escondida = false } = {}) {
  const { rl, linhas } = abrirTeclado();
  // Ao apagar, o readline redesenha a linha: precisa saber qual é a pergunta.
  rl.setPrompt(pergunta);
  process.stdout.write(pergunta);
  escondendo = escondida;
  const { value, done } = await linhas.next();
  escondendo = false;
  if (escondida) process.stdout.write("\n");
  if (done) throw new Error("A entrada acabou no meio das perguntas.");
  return value.trim();
}

const confirmar = async (pergunta) => /^s(im)?$/i.test(await perguntar(`${pergunta} [s/N] `));

/** Repete a pergunta até a resposta servir. Enter usa o `padrao`. */
async function perguntarAte(pergunta, { padrao, escondida, conferir }) {
  for (;;) {
    const dica = padrao === undefined ? "" : escondida ? " (Enter mantém o atual)" : ` [${padrao}]`;
    const digitado = await perguntar(`${pergunta}${dica}: `, { escondida });
    const r = conferir(digitado === "" && padrao !== undefined ? String(padrao) : digitado);
    if (!r.erro) return r.valor;
    console.log(`  ${r.erro}`);
  }
}

// --- ferramentas --------------------------------------------------------------

const funciona = ([comando, ...args]) =>
  spawnSync(comando, [...args, "--version"], { stdio: "ignore", timeout: 60_000 }).status === 0;

function acharPlatformio() {
  const doVsCode = join(homedir(), ".platformio", "penv", WINDOWS ? "Scripts" : "bin", WINDOWS ? "pio.exe" : "pio");
  const candidatos = [
    ["pio"],
    ["python", "-m", "platformio"],
    ["py", "-m", "platformio"],
    ["python3", "-m", "platformio"],
    ...(existsSync(doVsCode) ? [[doVsCode]] : []),
  ];
  return candidatos.find(funciona) ?? null;
}

/** Roda mostrando a saída; o Ctrl+C vai para o programa chamado. Devolve o código de saída. */
function rodar([comando, ...args]) {
  fecharTeclado();
  const ignorar = () => {};
  process.on("SIGINT", ignorar);
  return new Promise((resolver) => {
    const filho = spawn(comando, args, { stdio: "inherit" });
    const acabou = (codigo) => {
      process.off("SIGINT", ignorar);
      resolver(codigo ?? 1);
    };
    filho.on("error", (erro) => {
      console.log(`Não consegui rodar ${comando}: ${erro.message}`);
      acabou(1);
    });
    filho.on("close", acabou);
  });
}

async function exigirPlatformio() {
  const achado = acharPlatformio();
  if (achado) return achado;
  console.log("O PlatformIO (compila e grava o ESP32) não está instalado.");
  const python = [["py"], ["python"], ["python3"]].find(funciona);
  if (!python) {
    throw new Error("Instale o Python 3 (python.org, marcando \"Add python.exe to PATH\"), abra outro terminal e repita.");
  }
  if (!(await confirmar("Instalar agora com pip? Baixa da internet."))) {
    throw new Error(`Instale com: ${python[0]} -m pip install platformio`);
  }
  await rodar([...python, "-m", "pip", "install", "platformio"]);
  const instalado = acharPlatformio();
  if (!instalado) throw new Error("A instalação não terminou bem. Veja a mensagem do pip acima.");
  return instalado;
}

// --- passos -------------------------------------------------------------------

async function conferir() {
  titulo("Ferramentas");
  console.log(`Node ${process.version}`);
  const pio = await exigirPlatformio();
  console.log(`PlatformIO: ok (${pio.join(" ")})`);
  titulo("Portas USB (ligue a placa para ela aparecer)");
  await rodar([...pio, "device", "list"]);
  console.log("Nenhuma porta? Troque o cabo (precisa ser de dados) ou instale o driver CP210x ou CH340.");
}

const configAtual = () => (existsSync(CONFIG) ? lerConfig(readFileSync(CONFIG, "utf8")) : {});
const botoesAtuais = () => (existsSync(CONFIG) ? lerBotoes(readFileSync(CONFIG, "utf8")) : []);

async function configurar() {
  titulo("Configurar o botão");
  const antes = configAtual();
  const exemplo = lerConfig(readFileSync(MODELO, "utf8"));
  const jaTem = (nome) => (antes[nome] && antes[nome] !== exemplo[nome] ? antes[nome] : undefined);
  const obrigatorio = (nome) => (v) => (v ? { valor: v } : { erro: `${nome} não pode ficar vazio.` });

  const valores = {
    WIFI_NOME: await perguntarAte("Nome da rede Wi-Fi (2,4 GHz)", {
      padrao: jaTem("WIFI_NOME"),
      conferir: obrigatorio("O nome da rede"),
    }),
    WIFI_SENHA: await perguntarAte("Senha do Wi-Fi (não aparece na tela)", {
      padrao: jaTem("WIFI_SENHA"),
      escondida: true,
      conferir: (v) => ({ valor: v }),
    }),
    SERVIDOR_URL: await perguntarAte("Endereço do sistema", {
      padrao: antes.SERVIDOR_URL ?? SERVIDOR_PADRAO,
      conferir: (v) => {
        const r = conferirEndereco(v);
        return r.erro ? r : { valor: r.url };
      },
    }),
  };
  const token = (v) =>
    tokenTemFormato(v)
      ? { valor: v }
      : { erro: "Isso não parece um token. Copie o texto inteiro do Admin › Botões ESP32." };
  const pino = (uso) => (v) => {
    const r = conferirPino(v, uso);
    if (r.aviso) console.log(`  Atenção: ${r.aviso}`);
    return r.erro ? r : { valor: r.pino };
  };

  const botoesAntes = botoesAtuais();
  const quantos = await perguntarAte("Quantos botões nesta placa (1, ou a quantidade da caixa de botões)", {
    padrao: botoesAntes.length || 1,
    conferir: (v) => (/^([1-9]|1[0-2])$/.test(v) ? { valor: Number(v) } : { erro: "Digite um número de 1 a 12." }),
  });
  /** @type {{ pino: number, apertado: "BAIXO" | "ALTO", token: string }[]} */
  const botoes = [];
  if (quantos === 1) {
    valores.TOKEN_DO_BOTAO = await perguntarAte("Cole o token do botão e tecle Enter (não aparece na tela)", {
      padrao: jaTem("TOKEN_DO_BOTAO"),
      escondida: true,
      conferir: token,
    });
    console.log("Botão: 27 = fio entre o GPIO 27 e o GND. 0 = o botão BOOT da própria placa (sem fiação).");
    valores.PINO_BOTAO = await perguntarAte("Pino do botão", { padrao: antes.PINO_BOTAO ?? 27, conferir: pino("botao") });
  } else {
    console.log("Cada botão tem o seu token (Admin › Botões ESP32, um botão por mesa). O token é que diz a mesa.");
    console.log('O pino e o nível de cada um são os que o "descobrir" mostrou.');
    for (let i = 0; i < quantos; i++) {
      const antigo = botoesAntes[i];
      console.log(`\nBotão ${i + 1} de ${quantos}`);
      botoes.push({
        pino: await perguntarAte("  Pino", { padrao: antigo?.pino, conferir: pino("botao_da_caixa") }),
        apertado: await perguntarAte("  Apertado leva o pino para BAIXO ou ALTO", {
          padrao: antigo?.apertado ?? "BAIXO",
          conferir: (v) =>
            /^(baixo|alto)$/i.test(v) ? { valor: v.toUpperCase() } : { erro: "Responda BAIXO ou ALTO." },
        }),
        token: await perguntarAte("  Token do botão desta mesa (não aparece na tela)", {
          // No primeiro, vale o token que a placa já usava com um botão só.
          padrao: [antigo?.token, i === 0 ? antes.TOKEN_DO_BOTAO : undefined].find((t) => tokenTemFormato(t ?? "")),
          escondida: true,
          conferir: token,
        }),
      });
    }
  }
  const pinosDosBotoes = quantos === 1 ? [valores.PINO_BOTAO] : botoes.map((b) => b.pino);
  const repetido = conferirPinos(pinosDosBotoes, -1);
  if (repetido) throw new Error(`${repetido} Rode de novo: node scripts/botao/preparar.mjs configurar`);
  valores.PINO_LED = await perguntarAte("Pino do LED", {
    padrao: pinosDosBotoes.includes(antes.PINO_LED ?? 2) ? undefined : (antes.PINO_LED ?? 2),
    conferir: (v) => {
      const r = pino("led")(v);
      const erro = r.erro ?? conferirPinos(pinosDosBotoes, r.valor);
      return erro ? { erro } : r;
    },
  });
  // O bypass é segredo do projeto na Vercel: só vai para um Preview, e o guardado só para o mesmo endereço.
  valores.VERCEL_BYPASS = "";
  if (ehPreview(valores.SERVIDOR_URL)) {
    valores.VERCEL_BYPASS = await perguntarAte("Preview da Vercel: Protection Bypass (não aparece; vazio se não tiver)", {
      padrao: (antes.SERVIDOR_URL === valores.SERVIDOR_URL && antes.VERCEL_BYPASS) || undefined,
      escondida: true,
      conferir: (v) => ({ valor: v }),
    });
  }

  // Parte do config.h que já existe (mantém ajustes feitos à mão) ou do exemplo.
  const base = existsSync(CONFIG) ? readFileSync(CONFIG, "utf8") : readFileSync(MODELO, "utf8");
  writeFileSync(CONFIG, gravarBotoes(gerarConfig(base, valores), botoes));
  console.log("Gravado em firmware/botao-esp32/include/config.h (fora do Git: não vai para o repositório).");
}

async function testar() {
  titulo("Testar o endereço e o token");
  const cfg = configAtual();
  const botoes = botoesAtuais();
  // Placa de um botão: o token e o pino dos campos antigos.
  const lista = botoes.length > 0 ? botoes : [{ pino: cfg.PINO_BOTAO, token: cfg.TOKEN_DO_BOTAO ?? "" }];
  if (!cfg.SERVIDOR_URL || !lista.every((b) => tokenTemFormato(b.token))) {
    throw new Error("Configure antes: node scripts/botao/preparar.mjs configurar");
  }
  const endereco = `${cfg.SERVIDOR_URL}/api/pulsos/heartbeat`;
  console.log(`POST ${endereco}`);
  let todosOk = true;
  for (const botao of lista) {
    if (lista.length > 1) console.log(`\nBotão do pino ${botao.pino}:`);
    let resposta;
    try {
      resposta = await fetch(endereco, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${botao.token}`,
          ...(cfg.VERCEL_BYPASS ? { "x-vercel-protection-bypass": cfg.VERCEL_BYPASS } : {}),
        },
        body: "{}",
        redirect: "manual",
        signal: AbortSignal.timeout(30_000),
      });
    } catch (erro) {
      console.log(`Sem resposta: ${erro.cause?.message ?? erro.message}. Confira o endereço e a internet.`);
      return false;
    }
    const r = explicarResposta(resposta.status, await resposta.text());
    for (const linha of r.linhas) console.log(linha);
    todosOk = todosOk && r.ok;
  }
  return todosOk;
}

async function compilar(gravar) {
  titulo(gravar ? "Compilar e gravar na placa" : "Compilar");
  if (!existsSync(CONFIG)) throw new Error("Configure antes: node scripts/botao/preparar.mjs configurar");
  const pio = await exigirPlatformio();
  console.log("Na primeira vez ele baixa a plataforma do ESP32 (centenas de MB): pode levar vários minutos.");
  const codigo = await rodar([...pio, "run", "-d", PASTA, ...(gravar ? ["-t", "upload"] : [])]);
  if (codigo !== 0) {
    throw new Error(
      gravar
        ? "Não gravou. Se a mensagem for \"Failed to connect\", segure o botão BOOT quando aparecer \"Connecting...\". " +
            "Sem porta: cabo de dados e driver CP210x ou CH340. Se o erro for de compilação, copie a mensagem inteira."
        : "A compilação falhou. Copie a mensagem inteira acima para corrigir.",
    );
  }
}

async function monitor() {
  titulo("Monitor da placa (Ctrl+C para sair)");
  const pio = await exigirPlatformio();
  console.log("Se nada aparecer, aperte o botão EN (reset) da placa.");
  await rodar([...pio, "device", "monitor", "-d", PASTA]);
}

async function descobrir() {
  titulo("Descobrir a fiação (Ctrl+C para sair)");
  const pio = await exigirPlatformio();
  console.log("Deixe todos os botões soltos. Depois de gravar, aperte um de cada vez e anote o pino de cada mesa.");
  console.log('Este programa fica no lugar do botão: ao terminar, rode "node scripts/botao/preparar.mjs gravar".');
  const codigo = await rodar([...pio, "run", "-d", PASTA_DESCOBRIR, "-t", "upload", "-t", "monitor"]);
  if (codigo !== 0) throw new Error('Não gravou. Em "Failed to connect", segure o BOOT quando aparecer "Connecting...".');
}

async function tudo() {
  await conferir();
  if (!existsSync(CONFIG) || (await confirmar("\nJá existe um config.h. Mudar a configuração?"))) await configurar();
  while (!(await testar())) {
    if (!(await confirmar("Corrigir a configuração e testar de novo?"))) {
      if (await confirmar("Gravar na placa mesmo assim?")) break;
      return;
    }
    await configurar();
  }
  await perguntar("\nLigue a placa no USB deste computador e tecle Enter para gravar. ");
  await compilar(true);
  await monitor();
}

const PASSOS = {
  tudo,
  conferir,
  configurar,
  testar: async () => {
    if (!(await testar())) process.exitCode = 1;
  },
  compilar: () => compilar(false),
  gravar: async () => {
    await compilar(true);
    await monitor();
  },
  monitor,
  descobrir,
};

const pedido = process.argv[2] ?? "tudo";
if (!Object.hasOwn(PASSOS, pedido)) {
  console.log(AJUDA);
  process.exitCode = ["--ajuda", "-h", "ajuda"].includes(pedido) ? 0 : 1;
} else {
  try {
    await PASSOS[pedido]();
  } catch (erro) {
    console.log(`\n${erro.message}`);
    process.exitCode = 1;
  } finally {
    fecharTeclado();
  }
}
