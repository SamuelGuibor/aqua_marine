// A Server Action `gerarExportacao` com PDF (SCRUM-83) contra o banco das migrations, num PGlite em memória, com os dias de
// exemplo do protótipo. O serviço de PDF (fetch) e o S3 são de mentira; nada cai no Neon nem na AWS.
// Cobre: linha `exportacao` pronta com `arquivo_chave` (CA4), falha do serviço = linha `erro` + `pdf_falhou` e o Excel
// seguindo igual (CA5), período sem dado = nenhum PDF pedido, e o GET /api/exportar/<id> entregando o mesmo PDF (CA4).
import { eq } from "drizzle-orm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { semearDesempenho } from "../db/semear-desempenho-teste";
import { SECOES, type FiltrosExportar } from "../dominio/exportar";
import { AGORA_DESEMPENHO, DIAS_DESEMPENHO } from "../exemplos/desempenho-dados";
import type { Leitor } from "../consultas/agora";

const { pg, db } = novoBancoDeTeste();
const leitor = db as unknown as Leitor;
const estado = vi.hoisted(() => ({ usuarioId: "" as string, sessao: true, guardados: [] as string[], bucket: new Map<string, Uint8Array>() }));

vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, updateTag: () => undefined }));
vi.mock("@/lib/db/cliente", () => ({
  dbLeitura: () => leitor,
  transacao: (fn: (tx: unknown) => Promise<unknown>) => db.transaction(fn as never),
}));
vi.mock("@/lib/auditoria/origem", () => ({ origemDaRequisicao: async () => ({ ip: null, userAgent: null }) }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => undefined }));
vi.mock("@/lib/auth/acesso", () => {
  class AcessoNegado extends Error {
    motivo = "sem_sessao";
  }
  return {
    AcessoNegado,
    exigirRH: async () => {
      if (!estado.sessao) throw new AcessoNegado();
      return { usuarioId: estado.usuarioId, nome: "RH", papel: "rh" };
    },
  };
});
vi.mock("@/lib/exportar/armazenamento", async (original) => {
  const real = await original<typeof import("../exportar/armazenamento")>();
  return {
    ...real,
    guardarPdf: async (id: string, bytes: Uint8Array) => {
      estado.guardados.push(id);
      estado.bucket.set(real.chaveDoPdf(id), bytes);
      return real.chaveDoPdf(id);
    },
    lerPdf: async (chave: string) => estado.bucket.get(chave) ?? null,
  };
});

const { gerarExportacao } = await import("./exportar");
const { GET: baixar } = await import("../../app/api/exportar/[id]/route");
const { FolhaRelatorio } = await import("../../components/rh/FolhaRelatorio");
const { lerDadosDoRelatorio } = await import("../consultas/exportar");
const { montarRelatorio } = await import("../dominio/exportar");
const { exportacao, registroAcao, usuario } = await import("../db/schema");

const agora = new Date(AGORA_DESEMPENHO);
const pedido: FiltrosExportar = {
  tipo: "mensal",
  periodo: { tipo: "mes" },
  medida: null,
  setores: ["inj", "mon", "tes"],
  secoes: [...SECOES],
  formato: "pdf",
};
const PDF = new TextEncoder().encode("%PDF-1.7\nteste");
const linhasDaTabela = async () => db.select().from(exportacao);

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora });
  await semearDesempenho(pg, DIAS_DESEMPENHO);
  const [rh] = await db.select({ id: usuario.id }).from(usuario).limit(1);
  estado.usuarioId = rh.id;
}, 60_000);

afterAll(async () => {
  await pg.close();
});

beforeEach(() => {
  // Só a data é de mentira: o PGlite precisa dos temporizadores de verdade.
  vi.useFakeTimers({ toFake: ["Date"], now: agora });
  vi.stubEnv("AUTH_SECRET", "a".repeat(44));
  vi.stubEnv("APP_URL", "https://aquapulse.exemplo.com");
  vi.stubEnv("PDF_SERVICE_URL", "https://abc.lambda-url.sa-east-1.on.aws/");
  vi.stubEnv("PDF_SERVICE_TOKEN", "token-do-servico-de-pdf-123456");
  vi.stubEnv("S3_BUCKET", "bucket-de-teste");
  vi.stubEnv("AWS_REGION", "sa-east-1");
  estado.guardados.length = 0;
  estado.bucket.clear();
  estado.sessao = true;
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await db.delete(registroAcao);
  await db.delete(exportacao);
});

describe("gerarExportacao · PDF", () => {
  it("serviço respondeu: guarda no S3 e grava a linha pronta com a chave (CA4)", async () => {
    const chamadas: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      chamadas.push(url);
      return new Response(PDF);
    });

    const r = await gerarExportacao(pedido);

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(chamadas).toEqual(["https://abc.lambda-url.sa-east-1.on.aws/"]);
    expect(r.nome).toBe("aquapulse_mensal_2026-11_todas.pdf");
    expect(r.url).toBe(`/api/exportar/${r.id}`);
    expect(estado.guardados).toEqual([r.id]);

    const linhas = await linhasDaTabela();
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({
      id: r.id,
      formato: "pdf",
      status: "pronto",
      arquivoChave: `exportacoes/${r.id}.pdf`,
      erro: null,
      periodoDe: "2026-11-01",
      periodoAte: "2026-11-09",
    });
    const acoes = await db.select().from(registroAcao).where(eq(registroAcao.entidadeId, r.id));
    expect(acoes.map((a) => a.acao)).toEqual(["exportacao.gerada"]);
  });

  it("baixar de novo pelo GET /api/exportar/<id> entrega o mesmo PDF (CA4)", async () => {
    vi.stubGlobal("fetch", async () => new Response(PDF));
    const r = await gerarExportacao(pedido);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const baixarDe = (id: string) => baixar(new Request(`http://app/api/exportar/${id}`), { params: Promise.resolve({ id }) } as never);

    const resposta = await baixarDe(r.id);
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("content-type")).toBe("application/pdf");
    expect(resposta.headers.get("content-disposition")).toBe('attachment; filename="aquapulse_mensal_2026-11_todas.pdf"');
    expect(new Uint8Array(await resposta.arrayBuffer())).toEqual(PDF);

    // Sem sessão de RH: 401 e nenhum arquivo.
    estado.sessao = false;
    expect((await baixarDe(r.id)).status).toBe(401);
    estado.sessao = true;

    // O objeto sumiu do bucket (ciclo de vida de 30 dias): 404, não erro.
    estado.bucket.clear();
    const sumiu = await baixarDe(r.id);
    expect(sumiu.status).toBe(404);
    expect(await sumiu.json()).toEqual({ erro: "arquivo_expirou" });
  });

  it("serviço fora do ar: linha em erro com a mensagem, nada no S3, e o Excel continua funcionando (CA5)", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    const silencio = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const r = await gerarExportacao(pedido);
    expect(r).toEqual({ ok: false, erro: "pdf_falhou" });
    expect(estado.guardados).toHaveLength(0);
    const linhas = await linhasDaTabela();
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ formato: "pdf", status: "erro", arquivoChave: null });
    expect(linhas[0].erro).toContain("serviço de PDF");
    expect(linhas[0].erro).not.toContain("token-do-servico");

    const excel = await gerarExportacao({ ...pedido, formato: "xlsx" });
    expect(excel.ok).toBe(true);
    expect(await linhasDaTabela()).toHaveLength(2);
    silencio.mockRestore();
  });

  it("serviço sem configuração (PDF_SERVICE_URL vazia): mesma resposta de falha, com a causa gravada", async () => {
    vi.stubEnv("PDF_SERVICE_URL", "");
    const silencio = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await gerarExportacao(pedido)).toEqual({ ok: false, erro: "pdf_falhou" });
    const [linha] = await linhasDaTabela();
    expect(linha).toMatchObject({ status: "erro" });
    expect(linha.erro).toContain("PDF_SERVICE_URL");
    silencio.mockRestore();
  });

  it("período sem dado: sem_dados, serviço nem é chamado e nenhuma linha é gravada", async () => {
    let chamadas = 0;
    vi.stubGlobal("fetch", async () => {
      chamadas++;
      return new Response(PDF);
    });
    const r = await gerarExportacao({ ...pedido, periodo: { tipo: "datas", de: "2025-01-01", ate: "2025-01-31" } });
    expect(r).toEqual({ ok: false, erro: "sem_dados" });
    expect(chamadas).toBe(0);
    expect(await linhasDaTabela()).toHaveLength(0);
  });
});

describe("folha de impressão · números do protótipo (CA1)", () => {
  it("o Relatório mensal de novembro traz os mesmos números da prévia", async () => {
    const trecho = { de: "2026-11-01", ate: "2026-11-09" };
    const dados = await lerDadosDoRelatorio(trecho, { agora });
    const relatorio = montarRelatorio(dados, pedido, trecho);
    const html = renderToStaticMarkup(
      createElement(FolhaRelatorio, {
        modo: "impressao",
        tipo: "mensal",
        medida: null,
        setores: pedido.setores,
        relatorio,
        periodo: relatorio.periodo,
      }),
    );
    const texto = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    expect(texto).toContain("Novembro 2026");
    expect(texto).toContain("Placas 4.640");
    expect(texto).toContain("Área (m²) 7.313");
    expect(texto).toMatch(/Injetora 1\.504 2\.598,5 27/);
  });
});
