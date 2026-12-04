// Cliente do serviço de PDF (SCRUM-83): a Lambda em `services/pdf/`. O app manda o endereço da página de impressão e o
// texto do rodapé; a Lambda abre no Chromium e devolve o PDF. A proteção é o `PDF_SERVICE_TOKEN` no cabeçalho
// `Authorization`. Nunca coloque o token em mensagem de erro, log ou resposta ao navegador.

/**
 * Quanto o app espera pelo serviço. A Lambda aceita até 60 s, mas o RH não fica olhando um "Gerando…" por um minuto:
 * passando de 30 s o pedido é dado como falho (o cold start do Chromium leva uns 10 s).
 */
export const LIMITE_DO_SERVICO_MS = 30_000;

export type MotivoDaFalha = "nao_configurado" | "tempo_esgotado" | "sem_rede" | "recusado" | "servico" | "resposta_invalida";

export class FalhaDoPdf extends Error {
  constructor(
    readonly motivo: MotivoDaFalha,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "FalhaDoPdf";
  }
}

export type ConfigDoPdf = { url: string; token: string };

/** O endereço e o token do serviço, ou `null` se faltar um. O endereço é https (http só para um serviço local). */
export function configDoPdf(env: Record<string, string | undefined> = process.env): ConfigDoPdf | null {
  const url = env.PDF_SERVICE_URL?.trim();
  const token = env.PDF_SERVICE_TOKEN?.trim();
  if (!url || !token) return null;
  try {
    const u = new URL(url);
    const local = u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    return u.protocol === "https:" || local ? { url: u.href, token } : null;
  } catch {
    return null;
  }
}

type Opcoes = { config?: ConfigDoPdf | null; fetcher?: typeof fetch; limiteMs?: number };

/** Pede o PDF da página `url` (a de impressão, com o token curto). Lança `FalhaDoPdf` em qualquer falha. */
export async function gerarPdfPeloServico(pedido: { url: string; rodape: string }, opcoes: Opcoes = {}): Promise<Uint8Array> {
  const config = opcoes.config === undefined ? configDoPdf() : opcoes.config;
  if (!config) throw new FalhaDoPdf("nao_configurado", "Serviço de PDF não configurado (PDF_SERVICE_URL e PDF_SERVICE_TOKEN).");
  const fetcher = opcoes.fetcher ?? fetch;

  let resposta: Response;
  try {
    resposta = await fetcher(config.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.token}` },
      body: JSON.stringify(pedido),
      signal: AbortSignal.timeout(opcoes.limiteMs ?? LIMITE_DO_SERVICO_MS),
      cache: "no-store",
    });
  } catch (e) {
    const nome = (e as { name?: string }).name;
    if (nome === "TimeoutError" || nome === "AbortError") {
      throw new FalhaDoPdf("tempo_esgotado", "O serviço de PDF não respondeu a tempo.");
    }
    throw new FalhaDoPdf("sem_rede", "Não foi possível falar com o serviço de PDF.");
  }

  if (resposta.status === 401 || resposta.status === 403) {
    throw new FalhaDoPdf("recusado", "O serviço de PDF recusou o pedido (confira o PDF_SERVICE_TOKEN).");
  }
  if (!resposta.ok) throw new FalhaDoPdf("servico", `O serviço de PDF respondeu ${resposta.status}.`);

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await resposta.arrayBuffer());
  } catch {
    throw new FalhaDoPdf("tempo_esgotado", "O serviço de PDF não terminou de responder a tempo.");
  }
  // Todo PDF começa com "%PDF-": pega o caso de a Lambda (ou um proxy no caminho) devolver uma página de erro com 200.
  const cabecalho = new TextDecoder().decode(bytes.subarray(0, 5));
  if (cabecalho !== "%PDF-") throw new FalhaDoPdf("resposta_invalida", "O serviço de PDF devolveu algo que não é um PDF.");
  return bytes;
}
