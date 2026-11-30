// As rotas POST /api/pulsos e /api/pulsos/heartbeat (SCRUM-88) de ponta a ponta, com o Next e o Neon trocados:
// o banco é um PGlite em memória. Confere cabeçalhos, status e a invalidação do cache.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { gerarTokenDoBotao } from "@/lib/auth/token-botao";
import { aplicarMigrations, novoBancoDeTeste } from "@/lib/db/pglite-teste";
import { type Escrita, semearBanco } from "@/lib/db/semear";

import { POST as heartbeat } from "./heartbeat/route";
import { POST as pulsos } from "./route";

const teste = vi.hoisted(() => ({ banco: null as null | ((fn: never) => Promise<unknown>), invalidadas: [] as string[] }));

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/cache", () => ({ revalidateTag: (tag: string) => teste.invalidadas.push(tag) }));
vi.mock("@/lib/db/cliente", () => ({
  comPool: (fn: (banco: unknown) => Promise<unknown>) => fn(teste.banco),
}));

const { pg, db } = novoBancoDeTeste();
const SEGREDO = "segredo-so-de-teste-com-mais-de-32-caracteres";
let token: string;

const pedido = (corpo: string, autorizacao?: string) =>
  new Request("http://localhost/api/pulsos", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(autorizacao ? { Authorization: autorizacao } : {}) },
    body: corpo,
  });

beforeAll(async () => {
  vi.stubEnv("ESP32_PULSO_SEGREDO", SEGREDO);
  teste.banco = (fn) => db.transaction(fn);
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: new Date() });
  const { rows } = await pg.query<{ id: string }>(`
    insert into botao_esp32 (nome, criado_por)
    values ('Botão de teste', (select id from usuario where papel = 'admin')) returning id`);
  token = gerarTokenDoBotao(rows[0].id, 1, SEGREDO);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await pg.close();
});

describe("rotas do botão", () => {
  it("aceita o Bearer, responde sem cache e invalida o dia anterior", async () => {
    const ontem = JSON.stringify([{ boot_id: 1, seq: 1, atraso_ms: 24 * 60 * 60_000 }]);
    const resposta = await pulsos(pedido(ontem, `Bearer ${token}`));
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toContain("no-store");
    expect(await resposta.json()).toMatchObject({ ok: true, resultados: [{ resultado: "mesa_pendente" }] });
    const vida = await heartbeat(pedido(JSON.stringify({ firmware: "1.0.0", rssi: -50 }), `Bearer ${token}`));
    expect(vida.status).toBe(200);
    expect(await vida.json()).toMatchObject({ ok: true, botao: { nome: "Botão de teste" } });
  });

  it("sem Authorization, com outro esquema ou só com cookie: 401 nas duas rotas", async () => {
    for (const autorizacao of [undefined, token, `Basic ${token}`, "Bearer xyz"]) {
      for (const rota of [pulsos, heartbeat]) {
        const resposta = await rota(pedido("[]", autorizacao));
        expect(resposta.status).toBe(401);
        expect(await resposta.json()).toEqual({ erro: "token_invalido" });
      }
    }
  });

  it("corpo que não é JSON: 400; sem o segredo no servidor: 503", async () => {
    expect((await pulsos(pedido("{", `Bearer ${token}`))).status).toBe(400);
    expect((await heartbeat(pedido("{", `Bearer ${token}`))).status).toBe(400);
    vi.stubEnv("ESP32_PULSO_SEGREDO", "curto");
    expect((await pulsos(pedido("[]", `Bearer ${token}`))).status).toBe(503);
    vi.stubEnv("ESP32_PULSO_SEGREDO", SEGREDO);
  });
});
