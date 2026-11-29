// O que o simulador de botão manda (o mesmo formato do firmware, firmware/botao-esp32/include/protocolo.h).
// Puro: sem rede, para o teste conferir contra a validação do sistema.

const PADRAO = {
  url: "http://localhost:3000",
  apertos: 0,
  intervalo: 1000,
  semRede: false,
  repetir: false,
  confirmar: false,
  tokenArquivo: null,
  ajuda: false,
};

export const AJUDA = `Simula um botão ESP32 sem a placa.

  node scripts/botao/simular.mjs --url <endereço> [opções]

O token do botão vem da variável BOTAO_TOKEN ou de --token-arquivo (nunca como argumento).
Sem --apertos, só manda o sinal de vida.

  --url <endereço>       padrão http://localhost:3000
  --apertos <n>          quantos apertos (1 a 500)
  --intervalo <ms>       entre um aperto e outro (padrão 1000)
  --sem-rede             guarda os apertos e manda todos numa chamada só, como depois de uma queda do Wi-Fi
  --repetir              manda de novo a última chamada (tem que voltar "duplicado")
  --confirmar            obrigatório para mandar apertos: ELES CONTAM NA PRODUÇÃO REAL do dia
  --token-arquivo <arq>  arquivo só com o token

Preview protegido pela Vercel: variável VERCEL_BYPASS.`;

/** Os argumentos da linha de comando; lança `Error` com a explicação quando algo não serve. */
export function lerArgumentos(args) {
  const o = { ...PADRAO };
  for (let i = 0; i < args.length; i++) {
    const nome = args[i];
    const valor = () => {
      const v = args[++i];
      if (v === undefined || v.startsWith("--")) throw new Error(`Falta o valor de ${nome}.`);
      return v;
    };
    const inteiro = (min, max) => {
      const n = Number(valor());
      if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${nome} vai de ${min} a ${max}.`);
      return n;
    };
    if (nome === "--url") o.url = valor().replace(/\/+$/, "");
    else if (nome === "--apertos") o.apertos = inteiro(1, 500);
    else if (nome === "--intervalo") o.intervalo = inteiro(0, 3_600_000);
    else if (nome === "--sem-rede") o.semRede = true;
    else if (nome === "--repetir") o.repetir = true;
    else if (nome === "--confirmar") o.confirmar = true;
    else if (nome === "--token-arquivo") o.tokenArquivo = valor();
    else if (nome === "--ajuda" || nome === "-h") o.ajuda = true;
    else throw new Error(`Opção desconhecida: ${nome}`);
  }
  if (!/^https?:\/\/./.test(o.url)) throw new Error("--url tem que começar com https:// ou http://.");
  return o;
}

/**
 * Os itens de uma chamada. `apertos` = `{ seq, em }` (ms no relógio do simulador, do mais antigo para o mais novo);
 * o atraso é calculado na hora de enviar (`agora`), como no firmware.
 */
export function montarPulsos(bootId, apertos, agora) {
  return apertos.map(({ seq, em, anterior }) => ({
    boot_id: bootId,
    seq,
    atraso_ms: Math.max(0, Math.round(agora - em)),
    ...(anterior === undefined ? {} : { desde_anterior_ms: Math.round(em - anterior) }),
  }));
}

/** Divide em chamadas de até 25, como o firmware. */
export function emLotes(itens, tamanho = 25) {
  const lotes = [];
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho));
  return lotes;
}
