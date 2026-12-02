import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";

import type { FiltrosExportar } from "../dominio/exportar";
import type { ClienteS3 } from "./armazenamento";
import { gerarPdfDoRelatorio } from "./gerar-pdf";
import { FalhaDoPdf } from "./pdf";
import { conferirTokenDeImpressao, segredoDeImpressao } from "./token-impressao";

const ID = "3f2c9a52-0b6e-4f0a-9d5e-1a2b3c4d5e6f";
const AGORA = new Date("2026-12-02T12:49:00Z");
const TOKEN_DO_SERVICO = "token-do-servico-de-pdf-123456";
const env = {
  AUTH_SECRET: "a".repeat(44),
  APP_URL: "https://aquapulse.exemplo.com",
  PDF_SERVICE_URL: "https://abc.lambda-url.sa-east-1.on.aws/",
  PDF_SERVICE_TOKEN: TOKEN_DO_SERVICO,
};
const filtros: FiltrosExportar = {
  tipo: "mensal",
  periodo: { tipo: "anterior" },
  medida: null,
  setores: ["inj", "mon", "tes"],
  secoes: ["resumo"],
  formato: "pdf",
};
const trecho = { de: "2026-11-01", ate: "2026-11-30" };
const pedido = { id: ID, filtros, trecho, agora: AGORA };
const PDF = new TextEncoder().encode("%PDF-1.7\nconteudo");

function s3Falso() {
  const guardados: { chave: string; bytes: Uint8Array }[] = [];
  const cliente = {
    send: async (c: unknown) => {
      if (c instanceof PutObjectCommand) guardados.push({ chave: c.input.Key as string, bytes: c.input.Body as Uint8Array });
      else if (c instanceof GetObjectCommand) throw new Error("não deveria ler");
      return {};
    },
  } as unknown as ClienteS3;
  return { cliente, guardados };
}

describe("gerarPdfDoRelatorio", () => {
  it("pede ao serviço a página de impressão com um token válido e guarda o PDF no S3", async () => {
    const s3 = s3Falso();
    let chamada: { url: string; init: RequestInit } | null = null;
    const fetcher = (async (url: string, init: RequestInit) => {
      chamada = { url, init };
      return new Response(PDF);
    }) as unknown as typeof fetch;

    const chave = await gerarPdfDoRelatorio(pedido, { env, fetcher, s3: { cliente: s3.cliente, config: { bucket: "b", regiao: "sa-east-1" } } });

    expect(chave).toBe(`exportacoes/${ID}.pdf`);
    expect(s3.guardados).toEqual([{ chave, bytes: PDF }]);

    const visto = chamada as unknown as { url: string; init: RequestInit };
    expect(visto.url).toBe(env.PDF_SERVICE_URL);
    expect((visto.init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN_DO_SERVICO}`);
    const corpo = JSON.parse(visto.init.body as string) as { url: string; rodape: string };
    expect(corpo.rodape).toBe("Gerado em 02/12/2026 às 09:49");

    // O endereço é o da página de impressão do próprio app, e o token vale (e leva os filtros e o trecho do pedido).
    const endereco = new URL(corpo.url);
    expect(endereco.origin).toBe(env.APP_URL);
    expect(endereco.pathname).toBe("/relatorio/mensal");
    const carga = conferirTokenDeImpressao(endereco.searchParams.get("t"), segredoDeImpressao(env) as string, AGORA);
    expect(carga?.filtros).toEqual(filtros);
    expect(carga?.trecho).toEqual(trecho);
    // O token do serviço nunca vai na URL nem no corpo.
    expect(visto.init.body as string).not.toContain(TOKEN_DO_SERVICO);
  });

  it("serviço fora do ar: lança FalhaDoPdf e não grava nada no S3", async () => {
    const s3 = s3Falso();
    const fetcher = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const erro = await gerarPdfDoRelatorio(pedido, { env, fetcher, s3: { cliente: s3.cliente, config: { bucket: "b", regiao: "x" } } }).catch((e) => e);
    expect(erro).toBeInstanceOf(FalhaDoPdf);
    expect(erro.motivo).toBe("sem_rede");
    expect(s3.guardados).toHaveLength(0);
  });

  it("sem configuração (segredo, endereço do app ou serviço) falha antes de chamar a rede", async () => {
    let chamadas = 0;
    const fetcher = (async () => {
      chamadas++;
      return new Response(PDF);
    }) as unknown as typeof fetch;
    for (const faltando of ["AUTH_SECRET", "APP_URL", "PDF_SERVICE_URL", "PDF_SERVICE_TOKEN"] as const) {
      const sem = { ...env, [faltando]: undefined };
      const erro = await gerarPdfDoRelatorio(pedido, { env: sem, fetcher }).catch((e) => e);
      expect(erro, faltando).toBeInstanceOf(FalhaDoPdf);
      expect(erro.motivo, faltando).toBe("nao_configurado");
    }
    expect(chamadas).toBe(0);
  });
});
