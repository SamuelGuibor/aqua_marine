// registroParaAdmin contra o banco das migrations, num PGlite em memória (SCRUM-43 CA5).
// Nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { inicioDoPeriodo, POR_PAGINA, registroParaAdmin } from "./registro";

const { pg, db } = novoBancoDeTeste();
const leitor = db as unknown as Parameters<typeof registroParaAdmin>[1];

const AGORA = new Date("2026-11-27T18:36:00Z"); // 15:36 em São Paulo
const ADMIN = "00000000-0000-4000-8000-000000000001";
const TABLET = "00000000-0000-4000-8000-000000000002";

async function acao(r: {
  em: string;
  acao: string;
  ator: "usuario" | "tablet" | "sistema";
  entidade?: string;
  entidadeId?: string;
}) {
  await pg.query(
    `insert into registro_acao (ocorrido_em, ator, usuario_id, tablet_id, acao, entidade, entidade_id, depois)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      r.em,
      r.ator,
      r.ator === "usuario" ? ADMIN : null,
      r.ator === "tablet" ? TABLET : null,
      r.acao,
      r.entidade ?? null,
      r.entidadeId ?? null,
      JSON.stringify({ nome: "x" }),
    ],
  );
}

beforeAll(async () => {
  await aplicarMigrations(pg);
  await pg.query(
    `insert into setor (id, nome, nome_curto, descricao, slug, cor, ordem, unidade)
     values ('mon', 'Montagem', 'Montagem', 'Montagem', 'montagem', '#2DD4BF', 2, 'placas')`,
  );
  await pg.query(
    `insert into usuario (id, nome, papel, senha_hash) values ($1, 'Samuel', 'admin', 'hash')`,
    [ADMIN],
  );
  await pg.query(
    `insert into tablet (id, nome, setor_id, codigo, codigo_seq, criado_por)
     values ($1, 'Tablet Montagem', 'mon', 'TAB-MONT-01', 1, $2)`,
    [TABLET, ADMIN],
  );
  await acao({ em: "2026-11-27T12:00:00Z", acao: "tablet.criado", ator: "usuario", entidade: "tablet", entidadeId: TABLET });
  await acao({ em: "2026-11-27T13:00:00Z", acao: "tablet.vinculado", ator: "tablet", entidade: "tablet", entidadeId: TABLET });
  await acao({ em: "2026-11-27T14:00:00Z", acao: "login.sucesso", ator: "usuario", entidade: "usuario", entidadeId: ADMIN });
  // Ontem às 23:30 em São Paulo (02:30 UTC de hoje): fica fora de "hoje".
  await acao({ em: "2026-11-27T02:30:00Z", acao: "meta.alterada", ator: "sistema" });
  // 10 dias atrás: só em "30 dias".
  await acao({ em: "2026-11-17T15:00:00Z", acao: "usuario.criado", ator: "usuario", entidade: "usuario", entidadeId: ADMIN });
}, 60_000);

afterAll(async () => {
  await pg.close();
});

describe("inicioDoPeriodo", () => {
  it("usa a meia-noite de São Paulo", () => {
    expect(inicioDoPeriodo("hoje", AGORA).toISOString()).toBe("2026-11-27T03:00:00.000Z");
    expect(inicioDoPeriodo("7", AGORA).toISOString()).toBe("2026-11-21T03:00:00.000Z");
    expect(inicioDoPeriodo("30", AGORA).toISOString()).toBe("2026-10-29T03:00:00.000Z");
    // 01:00 UTC do dia 28 ainda é dia 27 em São Paulo.
    expect(inicioDoPeriodo("hoje", new Date("2026-11-28T01:00:00Z")).toISOString()).toBe(
      "2026-11-27T03:00:00.000Z",
    );
  });
});

describe("registroParaAdmin", () => {
  it("lista do mais novo para o mais antigo, com quem fez e onde", async () => {
    const { itens, temMais } = await registroParaAdmin({ periodo: "hoje", agora: AGORA }, leitor);
    expect(temMais).toBe(false);
    expect(itens.map((i) => i.acao)).toEqual(["login.sucesso", "tablet.vinculado", "tablet.criado"]);
    expect(itens[0]).toMatchObject({ ator: "usuario", quemNome: "Samuel", quemPapel: "admin", ondeNome: "Samuel" });
    expect(itens[1]).toMatchObject({ ator: "tablet", quemNome: "Tablet Montagem", ondeNome: "Tablet Montagem" });
    expect(itens[2].depois).toEqual({ nome: "x" });
  });

  it("filtra por período e por grupo", async () => {
    const sete = await registroParaAdmin({ periodo: "7", agora: AGORA }, leitor);
    expect(sete.itens.map((i) => i.acao)).toContain("meta.alterada");
    expect(sete.itens.find((i) => i.acao === "meta.alterada")).toMatchObject({ ator: "sistema", quemNome: null });
    expect(sete.itens.map((i) => i.acao)).not.toContain("usuario.criado");

    const trinta = await registroParaAdmin({ periodo: "30", agora: AGORA }, leitor);
    expect(trinta.itens).toHaveLength(5);

    const tablets = await registroParaAdmin({ periodo: "30", grupo: "tablets", agora: AGORA }, leitor);
    expect(tablets.itens.map((i) => i.acao)).toEqual(["tablet.vinculado", "tablet.criado"]);
  });

  it("mostra 50 por página e avisa que há mais", async () => {
    for (let i = 0; i < POR_PAGINA; i++) {
      await acao({ em: `2026-11-26T1${i % 10}:00:${String(i).padStart(2, "0")}Z`, acao: "login.saida", ator: "usuario" });
    }
    const uma = await registroParaAdmin({ periodo: "30", agora: AGORA }, leitor);
    expect(uma.itens).toHaveLength(POR_PAGINA);
    expect(uma.temMais).toBe(true);
    const duas = await registroParaAdmin({ periodo: "30", paginas: 2, agora: AGORA }, leitor);
    expect(duas.itens).toHaveLength(POR_PAGINA + 5);
    expect(duas.temMais).toBe(false);
  });
});
