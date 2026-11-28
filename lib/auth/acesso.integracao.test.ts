// `exigirRH`, `exigirAdmin`, `paginaExige*` e `exigirTablet` contra o banco das migrations num PGlite
// em memória. O cookie (Auth.js e next/headers) é simulado; o banco é o de verdade. Nada cai no Neon.
import { beforeAll, afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";

const estado = vi.hoisted(() => ({
  db: null as unknown,
  sessao: null as null | { usuarioId?: string; senhaVersao?: number },
  cookies: {} as Record<string, string>,
  cabecalhos: {} as Record<string, string>,
}));

vi.mock("../db/cliente", () => ({
  dbLeitura: () => estado.db,
  transacao: (fn: (tx: unknown) => Promise<unknown>) =>
    (estado.db as { transaction: (f: typeof fn) => Promise<unknown> }).transaction(fn),
}));
vi.mock("./auth", () => ({ auth: async () => estado.sessao }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nome: string) => (nome in estado.cookies ? { name: nome, value: estado.cookies[nome] } : undefined),
  }),
  headers: async () => new Headers(estado.cabecalhos),
}));
// Fora do Next não há requisição; `connection()` só serve para tirar a leitura do prerender.
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));

import {
  AcessoNegado,
  exigirAdmin,
  exigirRH,
  exigirTablet,
  lerSessao,
  lerTabletDoAparelho,
  paginaExigeAdmin,
  paginaExigeRH,
} from "./acesso";
import { vincularAparelho } from "./aparelho";
import { arquivarTabletNoBanco, criarTabletNoBanco, gerarNovoCodigoNoBanco } from "./cadastro-tablets";

const { pg, db } = novoBancoDeTeste();
estado.db = db;

const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];

let admin: string;
let rh: string;

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, {
    senhaAdmin: "senha-de-teste-local",
    agora: new Date("2026-11-25T12:00:00Z"),
  });
  ({ id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'"));
  ({ id: rh } = await um<{ id: string }>(
    "insert into usuario (nome, papel, senha_hash) values ('TESTE RH', 'rh', 'x') returning id",
  ));
}, 60_000);

afterAll(() => pg.close());

beforeEach(() => {
  estado.sessao = null;
  estado.cookies = {};
  estado.cabecalhos = {};
});

const motivo = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    if (e instanceof AcessoNegado) return e.motivo;
    throw e;
  }
  return "passou";
};

/** O `redirect()` do Next lança um erro com o destino no `digest`. */
const destino = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    const digest = String((e as { digest?: string }).digest ?? "");
    if (digest.startsWith("NEXT_REDIRECT")) return digest.split(";")[2];
    throw e;
  }
  return "passou";
};

describe("exigirRH e exigirAdmin (SCRUM-34 CA3)", () => {
  it("sem sessão, os dois recusam", async () => {
    expect(await motivo(exigirRH())).toBe("sem_sessao");
    expect(await motivo(exigirAdmin())).toBe("sem_sessao");
  });

  it("com papel rh, exigirRH passa e exigirAdmin recusa", async () => {
    estado.sessao = { usuarioId: rh, senhaVersao: 1 };
    await expect(exigirRH()).resolves.toMatchObject({ usuarioId: rh, papel: "rh", nome: "TESTE RH" });
    expect(await motivo(exigirAdmin())).toBe("sem_permissao");
  });

  it("admin passa nos dois", async () => {
    estado.sessao = { usuarioId: admin, senhaVersao: 1 };
    await expect(exigirRH()).resolves.toMatchObject({ papel: "admin" });
    await expect(exigirAdmin()).resolves.toMatchObject({ usuarioId: admin, papel: "admin" });
  });

  it("senha_versao diferente ou usuário desativado derruba a sessão (CA6)", async () => {
    estado.sessao = { usuarioId: rh, senhaVersao: 1 };
    await pg.exec(`update usuario set senha_versao = 2 where id = '${rh}'`);
    expect(await lerSessao()).toBeNull();
    expect(await motivo(exigirRH())).toBe("sem_sessao");

    estado.sessao = { usuarioId: rh, senhaVersao: 2 };
    expect(await lerSessao()).not.toBeNull();
    await pg.exec(`update usuario set ativo = false where id = '${rh}'`);
    expect(await motivo(exigirRH())).toBe("sem_sessao");
    await pg.exec(`update usuario set ativo = true, senha_versao = 1 where id = '${rh}'`);
  });

  it("cookie sem os campos da sessão não passa", async () => {
    estado.sessao = { usuarioId: rh };
    expect(await motivo(exigirRH())).toBe("sem_sessao");
  });
});

describe("paginaExige* (SCRUM-34 CA2)", () => {
  it("sem cookie vai para /entrar; cookie que não vale mais vai para /entrar?sessao=encerrada", async () => {
    expect(await destino(paginaExigeRH())).toBe("/entrar");
    estado.sessao = { usuarioId: rh, senhaVersao: 99 };
    expect(await destino(paginaExigeRH())).toBe("/entrar?sessao=encerrada");
  });

  it("papel rh abrindo o Admin vai para /area", async () => {
    estado.sessao = { usuarioId: rh, senhaVersao: 1 };
    expect(await destino(paginaExigeAdmin())).toBe("/area");
    await expect(paginaExigeRH()).resolves.toMatchObject({ papel: "rh" });
  });
});

describe("exigirTablet (SCRUM-36 CA6)", () => {
  const vincular = async (codigo: string, ip: string) => {
    const r = await db.transaction((tx) =>
      vincularAparelho(tx, { codigo, usuarioId: admin, origem: { ip } }),
    );
    if (!r.ok) throw new Error(r.erro);
    return r.token;
  };

  it("token ativo devolve o tablet, pelo Bearer ou pelo cookie", async () => {
    const criado = await db.transaction((tx) =>
      criarTabletNoBanco(tx, { nome: "TESTE Ativo", setorId: "mon" }, { usuarioId: admin }),
    );
    if (!criado.ok) throw new Error(criado.erro);
    const token = await vincular(criado.codigo, "10.0.0.1");

    const pedido = new Request("http://x/api", { headers: { authorization: `Bearer ${token}` } });
    await expect(exigirTablet(pedido)).resolves.toMatchObject({
      tabletId: criado.tabletId,
      setorId: "mon",
      setorNome: "Montagem",
      modo: "setor",
      nome: "TESTE Ativo",
      codigo: criado.codigo,
    });

    const comCookie = new Request("http://x/api", { headers: { cookie: `outro=1; aquapulse_tablet=${token}` } });
    await expect(exigirTablet(comCookie)).resolves.toMatchObject({ tabletId: criado.tabletId });

    estado.cookies = { aquapulse_tablet: token };
    await expect(exigirTablet()).resolves.toMatchObject({ tabletId: criado.tabletId });
    await expect(lerTabletDoAparelho()).resolves.toMatchObject({ tabletId: criado.tabletId });
  });

  it("token inexistente é recusado", async () => {
    expect(await motivo(exigirTablet(new Request("http://x", { headers: { authorization: "Bearer nada" } })))).toBe(
      "sem_tablet",
    );
    expect(await motivo(exigirTablet())).toBe("sem_tablet");
    expect(await lerTabletDoAparelho()).toBeNull();
  });

  it("token revogado é recusado", async () => {
    const criado = await db.transaction((tx) =>
      criarTabletNoBanco(tx, { nome: "TESTE Revogado", setorId: "inj" }, { usuarioId: admin }),
    );
    if (!criado.ok) throw new Error(criado.erro);
    const token = await vincular(criado.codigo, "10.0.0.2");
    await db.transaction((tx) => gerarNovoCodigoNoBanco(tx, criado.tabletId, { usuarioId: admin }));
    estado.cookies = { aquapulse_tablet: token };
    expect(await motivo(exigirTablet())).toBe("sem_tablet");
  });

  it("token de tablet arquivado é recusado", async () => {
    const criado = await db.transaction((tx) =>
      criarTabletNoBanco(tx, { nome: "TESTE Arquivado", setorId: "tes" }, { usuarioId: admin }),
    );
    if (!criado.ok) throw new Error(criado.erro);
    const token = await vincular(criado.codigo, "10.0.0.3");
    // Arquivado direto no banco, sem revogar, para provar que o arquivamento sozinho já recusa.
    await pg.exec(`update tablet set arquivado_em = now() where id = '${criado.tabletId}'`);
    estado.cookies = { aquapulse_tablet: token };
    expect(await motivo(exigirTablet())).toBe("sem_tablet");
    // E arquivar pela regra também revoga o vínculo.
    await pg.exec(`update tablet set arquivado_em = null where id = '${criado.tabletId}'`);
    await db.transaction((tx) => arquivarTabletNoBanco(tx, criado.tabletId, { usuarioId: admin }));
    const vinculo = await um<{ revogado_motivo: string }>(
      `select revogado_motivo from tablet_vinculo where tablet_id = '${criado.tabletId}'`,
    );
    expect(vinculo.revogado_motivo).toBe("desvinculado_admin");
  });

  it("grava o último acesso no máximo uma vez por minuto", async () => {
    const criado = await db.transaction((tx) =>
      criarTabletNoBanco(tx, { nome: "TESTE Acesso", setorId: "mon" }, { usuarioId: admin }),
    );
    if (!criado.ok) throw new Error(criado.erro);
    const token = await vincular(criado.codigo, "10.0.0.4");
    await pg.exec(
      `update tablet_vinculo set ultimo_acesso_em = now() - interval '2 minutes' where tablet_id = '${criado.tabletId}'`,
    );
    estado.cookies = { aquapulse_tablet: token };
    await exigirTablet();
    const { recente } = await um<{ recente: boolean }>(
      `select ultimo_acesso_em > now() - interval '30 seconds' as recente from tablet_vinculo where tablet_id = '${criado.tabletId}'`,
    );
    expect(recente).toBe(true);
  });
});
