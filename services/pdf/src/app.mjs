// A lógica do serviço de PDF (SCRUM-83), sem Lambda e sem navegador (o PDF vem de `gerarPdf`, injetado): serve à Lambda
// (`lambda.mjs`), ao servidor local (`local.mjs`) e aos testes.
//
//   GET  /saude  → 200 se o serviço está configurado (token e origens), 503 se não. Sem token: é a rota do monitor.
//   POST /       → corpo JSON `{ url, rodape }`; cabeçalho `Authorization: Bearer <PDF_SERVICE_TOKEN>`.
//                  401 sem o token certo; 400 para corpo ruim ou endereço que não é do app; 200 `application/pdf`.
//
// Nunca registre o token, o cabeçalho `Authorization` nem a query da URL (`?t=` é o token de 5 minutos da página).
import { createHash, timingSafeEqual } from "node:crypto";

import { configCompleta } from "./config.mjs";
import { enderecoPermitido } from "./endereco.mjs";
import { TAMANHO_MAXIMO_DO_RODAPE } from "./rodape.mjs";

/** A página de impressão respondeu com erro (ex.: 401 por token vencido). */
export class ErroDaPagina extends Error {
  constructor(status) {
    super(`A página de impressão respondeu ${status}.`);
    this.name = "ErroDaPagina";
    this.status = status;
  }
}

/** O Chromium não terminou a tempo. */
export class ErroDeTempo extends Error {
  constructor() {
    super("A página não ficou pronta a tempo.");
    this.name = "ErroDeTempo";
  }
}

const JSON_ = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const json = (status, corpo) => ({ status, cabecalhos: JSON_, corpo: JSON.stringify(corpo) });

/** Compara em tempo constante (o hash deixa os dois lados com o mesmo tamanho). */
function mesmoToken(recebido, esperado) {
  const a = createHash("sha256").update(recebido).digest();
  const b = createHash("sha256").update(esperado).digest();
  return timingSafeEqual(a, b);
}

function tokenDoCabecalho(autorizacao) {
  const partes = /^Bearer (.+)$/.exec(typeof autorizacao === "string" ? autorizacao.trim() : "");
  return partes ? partes[1] : "";
}

export function criarApp({ config, gerarPdf, registrar = () => {} }) {
  /** @param {{ metodo: string, caminho: string, autorizacao?: string, corpoTexto?: string }} pedido */
  async function tratar({ metodo, caminho, autorizacao, corpoTexto }) {
    const inicio = Date.now();
    const resposta = await responder({ metodo, caminho, autorizacao, corpoTexto });
    // Só método, caminho (sem query), status e duração.
    registrar(`${metodo} ${caminho} ${resposta.status} ${Date.now() - inicio}ms`);
    return resposta;
  }

  async function responder({ metodo, caminho, autorizacao, corpoTexto }) {
    if (caminho === "/saude") {
      if (metodo !== "GET" && metodo !== "HEAD") return json(405, { erro: "metodo_nao_permitido" });
      return configCompleta(config) ? json(200, { ok: true }) : json(503, { ok: false, erro: "sem_configuracao" });
    }
    if (caminho !== "/" && caminho !== "") return json(404, { erro: "nao_encontrado" });
    if (metodo !== "POST") return json(405, { erro: "metodo_nao_permitido" });

    // Sem token configurado ninguém é autorizado (falha fechada).
    if (!configCompleta(config)) return json(503, { erro: "sem_configuracao" });
    const recebido = tokenDoCabecalho(autorizacao);
    if (!recebido || !mesmoToken(recebido, config.token)) return json(401, { erro: "nao_autorizado" });

    let pedido;
    try {
      pedido = JSON.parse(corpoTexto || "");
    } catch {
      return json(400, { erro: "corpo_invalido" });
    }
    if (typeof pedido !== "object" || pedido === null) return json(400, { erro: "corpo_invalido" });
    const { url, rodape } = pedido;
    if (typeof rodape !== "string" || rodape.length === 0 || rodape.length > TAMANHO_MAXIMO_DO_RODAPE) {
      return json(400, { erro: "rodape_invalido" });
    }
    const endereco = enderecoPermitido(url, config);
    if (!endereco) return json(400, { erro: "endereco_invalido" });

    try {
      const pdf = await gerarPdf({ url: endereco, rodape });
      return {
        status: 200,
        cabecalhos: { "content-type": "application/pdf", "content-disposition": 'inline; filename="relatorio.pdf"', "cache-control": "no-store" },
        corpo: pdf,
      };
    } catch (e) {
      if (e instanceof ErroDaPagina) return json(502, { erro: "pagina_indisponivel", status: e.status });
      if (e instanceof ErroDeTempo) return json(504, { erro: "tempo_esgotado" });
      // A mensagem do erro pode citar a URL (com o token da página): só o tipo vai para o log.
      registrar(`falha ao gerar o PDF: ${e instanceof Error ? e.name : "erro"}`);
      return json(500, { erro: "falha_ao_gerar" });
    }
  }

  return { tratar };
}
