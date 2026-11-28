// Regras de login, tablets e usuários contra o banco das migrations num PGlite em memória.
// Nada cai no Neon. Senhas aqui são de teste.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminUsuarios } from "../consultas/usuarios";
import { linhasDeTablets } from "../consultas/tablets";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { tabletDoToken, vincularAparelho, desvincularAparelho } from "./aparelho";
import {
  criarTabletNoBanco,
  desvincularTabletNoBanco,
  editarTabletNoBanco,
  gerarNovoCodigoNoBanco,
} from "./cadastro-tablets";
import { criarUsuarioNoBanco, desativarUsuarioNoBanco, redefinirSenhaNoBanco } from "./cadastro-usuarios";
import { autenticarPorSenha } from "./login";

const { pg, db } = novoBancoDeTeste();
const SENHA_ADMIN = "senha-de-teste-local";

const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];
const todos = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows;
const contar = async (consulta: string) => (await um<{ n: number }>(`select count(*)::int as n from ${consulta}`)).n;

let admin: string;
const autor = () => ({ usuarioId: admin, origem: { ip: "200.0.0.1", userAgent: "Teste" } });

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: SENHA_ADMIN, agora: new Date("2026-11-25T12:00:00Z") });
  ({ id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'"));
}, 60_000);

afterAll(() => pg.close());

describe("login por senha (SCRUM-34)", () => {
  const entrar = (senha: string, ip: string, agora = new Date()) =>
    db.transaction((tx) => autenticarPorSenha(tx, { senha, origem: { ip, userAgent: "Teste" }, agora }));

  it("senha do admin entra, atualiza o último acesso e grava login.sucesso com IP (CA1, CA7)", async () => {
    const r = await entrar(SENHA_ADMIN, "1.1.1.1");
    expect(r).toMatchObject({ ok: true, usuario: { id: admin, papel: "admin", senhaVersao: 1 } });
    const u = await um<{ ultimo_acesso_em: Date | null }>(`select ultimo_acesso_em from usuario where id = '${admin}'`);
    expect(u.ultimo_acesso_em).toBeInstanceOf(Date);
    const linha = await um<Record<string, unknown>>(
      "select * from registro_acao where acao = 'login.sucesso' order by id desc limit 1",
    );
    expect(linha).toMatchObject({ ator: "usuario", usuario_id: admin, ip: "1.1.1.1", user_agent: "Teste" });
  });

  it("senha errada ou vazia é recusada e grava login.recusado sem a senha (CA1, CA7, CA8)", async () => {
    expect(await entrar("senha-errada-123", "2.2.2.2")).toEqual({ ok: false, erro: "senha_incorreta" });
    expect(await entrar("", "2.2.2.2")).toEqual({ ok: false, erro: "senha_incorreta" });
    const linhas = await todos<Record<string, unknown>>(
      "select * from registro_acao where acao = 'login.recusado' and ip = '2.2.2.2'",
    );
    expect(linhas).toHaveLength(2);
    expect(JSON.stringify(linhas)).not.toContain("senha-errada-123");
    const tudo = await todos("select * from registro_acao");
    expect(JSON.stringify(tudo)).not.toContain(SENHA_ADMIN);
  });

  it("5 erros seguidos bloqueiam a 6ª mesmo com a senha certa; uma linha por tentativa (CA4)", async () => {
    const t0 = new Date("2026-11-28T15:00:00Z").getTime();
    for (let i = 0; i < 5; i++) {
      expect(await entrar(`errada-${i}-xyz`, "3.3.3.3", new Date(t0 + i * 1000))).toMatchObject({
        erro: "senha_incorreta",
      });
    }
    expect(await entrar(SENHA_ADMIN, "3.3.3.3", new Date(t0 + 10_000))).toEqual({
      ok: false,
      erro: "muitas_tentativas",
    });
    // Outro endereço não é afetado.
    expect(await entrar(SENHA_ADMIN, "4.4.4.4", new Date(t0 + 10_000))).toMatchObject({ ok: true });
    expect(await contar("tentativa_acesso where alvo = 'login' and chave = '3.3.3.3'")).toBe(6);
    // Passados 15 min do último erro, entra de novo.
    expect(await entrar(SENHA_ADMIN, "3.3.3.3", new Date(t0 + 10_000 + 15 * 60_000))).toMatchObject({ ok: true });
  });

  it("usuário desativado não entra", async () => {
    const criado = await db.transaction((tx) =>
      criarUsuarioNoBanco(tx, { nome: "TESTE Desativado", papel: "rh", senha: "senha-do-desativado" }, autor()),
    );
    if (!criado.ok) throw new Error(criado.erro);
    expect(await entrar("senha-do-desativado", "5.5.5.5")).toMatchObject({ ok: true });
    await db.transaction((tx) => desativarUsuarioNoBanco(tx, criado.usuarioId, autor()));
    expect(await entrar("senha-do-desativado", "5.5.5.5")).toMatchObject({ erro: "senha_incorreta" });
  });
});

describe("cadastro de tablets (SCRUM-36)", () => {
  const criar = (nome: string, setorId: string) =>
    db.transaction((tx) => criarTabletNoBanco(tx, { nome, setorId }, autor()));

  it("códigos com o prefixo do setor e número global em sequência (CA2)", async () => {
    const a = await criar("TESTE Montagem 1", "mon");
    const b = await criar("TESTE Injetora 1", "inj");
    expect(a).toMatchObject({ ok: true });
    expect(b).toMatchObject({ ok: true });
    if (!a.ok || !b.ok) return;
    const na = Number(a.codigo.split("-")[2]);
    expect(a.codigo).toMatch(/^TAB-MONT-\d{2,}$/);
    expect(b.codigo).toBe(`TAB-INJE-${String(na + 1).padStart(2, "0")}`);
    const linha = await um<Record<string, unknown>>(
      `select * from registro_acao where acao = 'tablet.criado' and entidade_id = '${a.tabletId}'`,
    );
    expect(linha).toMatchObject({ ator: "usuario", usuario_id: admin, depois: { nome: "TESTE Montagem 1", setor_id: "mon" } });
  });

  it("nome vazio, repetido (sem diferenciar maiúsculas) ou setor inválido é recusado (CA2)", async () => {
    expect(await criar("   ", "mon")).toEqual({ ok: false, erro: "nome_vazio" });
    expect(await criar("teste montagem 1", "tes")).toEqual({ ok: false, erro: "nome_repetido" });
    expect(await criar("TESTE Outro", "xyz")).toEqual({ ok: false, erro: "setor_invalido" });
  });

  it("editar muda nome e setor sem mudar o código; grava só o que mudou", async () => {
    const c = await criar("TESTE Editar", "mon");
    if (!c.ok) throw new Error(c.erro);
    expect(
      await db.transaction((tx) =>
        editarTabletNoBanco(tx, { tabletId: c.tabletId, nome: "TESTE Montagem 1", setorId: "mon" }, autor()),
      ),
    ).toEqual({ ok: false, erro: "nome_repetido" });
    expect(
      await db.transaction((tx) =>
        editarTabletNoBanco(tx, { tabletId: c.tabletId, nome: "TESTE Editado", setorId: "tes" }, autor()),
      ),
    ).toEqual({ ok: true });
    const t = await um<{ codigo: string; setor_id: string }>(`select codigo, setor_id from tablet where id = '${c.tabletId}'`);
    expect(t).toEqual({ codigo: c.codigo, setor_id: "tes" });
    const linha = await um<Record<string, unknown>>(
      `select antes, depois from registro_acao where acao = 'tablet.editado' and entidade_id = '${c.tabletId}'`,
    );
    expect(linha).toEqual({
      antes: { nome: "TESTE Editar", setor_id: "mon" },
      depois: { nome: "TESTE Editado", setor_id: "tes" },
    });
    expect(
      await db.transaction((tx) =>
        editarTabletNoBanco(tx, { tabletId: "00000000-0000-0000-0000-000000000000", nome: "X", setorId: "mon" }, autor()),
      ),
    ).toEqual({ ok: false, erro: "nao_encontrado" });
  });

  it("vincular guarda só o hash; sem sessão ou código inexistente só grava a tentativa (CA3)", async () => {
    const c = await criar("TESTE Vincular", "mon");
    if (!c.ok) throw new Error(c.erro);
    const vinculosAntes = await contar("tablet_vinculo");

    const semSessao = await db.transaction((tx) =>
      vincularAparelho(tx, { codigo: c.codigo, usuarioId: null, origem: { ip: "6.6.6.6" } }),
    );
    expect(semSessao).toEqual({ ok: false, erro: "sem_sessao" });
    const inexistente = await db.transaction((tx) =>
      vincularAparelho(tx, { codigo: "TAB-MONT-999", usuarioId: admin, origem: { ip: "6.6.6.6" } }),
    );
    expect(inexistente).toEqual({ ok: false, erro: "nao_encontrado" });
    expect(await contar("tablet_vinculo")).toBe(vinculosAntes);
    expect(await contar("tentativa_acesso where alvo = 'vinculo' and chave = '6.6.6.6' and not sucesso")).toBe(2);

    // Minúsculas e espaços no meio valem.
    const digitado = ` ${c.codigo.toLowerCase().replace("-", " - ")} `;
    const r = await db.transaction((tx) =>
      vincularAparelho(tx, { codigo: digitado, usuarioId: admin, origem: { ip: "6.6.6.6", userAgent: "Tablet" } }),
    );
    expect(r).toMatchObject({
      ok: true,
      tablet: { id: c.tabletId, nome: "TESTE Vincular", codigo: c.codigo, setorId: "mon", setorNome: "Montagem" },
    });
    if (!r.ok) return;
    const vinculos = await todos<{ token_hash: string; revogado_em: Date | null }>(
      `select token_hash, revogado_em from tablet_vinculo where tablet_id = '${c.tabletId}'`,
    );
    expect(vinculos).toHaveLength(1);
    expect(vinculos[0].revogado_em).toBeNull();
    expect(vinculos[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(await todos("select * from tablet_vinculo"))).not.toContain(r.token);
    expect(JSON.stringify(await todos("select * from registro_acao"))).not.toContain(r.token);
  });

  it("10 códigos errados do mesmo endereço bloqueiam o vínculo", async () => {
    for (let i = 0; i < 10; i++) {
      await db.transaction((tx) =>
        vincularAparelho(tx, { codigo: `TAB-XXXX-${i}`, usuarioId: admin, origem: { ip: "7.7.7.7" } }),
      );
    }
    const c = await criar("TESTE Bloqueio", "inj");
    if (!c.ok) throw new Error(c.erro);
    expect(
      await db.transaction((tx) => vincularAparelho(tx, { codigo: c.codigo, usuarioId: admin, origem: { ip: "7.7.7.7" } })),
    ).toEqual({ ok: false, erro: "muitas_tentativas" });
  });

  it("o segundo aparelho substitui o primeiro (CA4)", async () => {
    const c = await criar("TESTE Dois Aparelhos", "tes");
    if (!c.ok) throw new Error(c.erro);
    const vincular = () =>
      db.transaction((tx) => vincularAparelho(tx, { codigo: c.codigo, usuarioId: admin, origem: { ip: "8.8.8.8" } }));
    const primeiro = await vincular();
    const segundo = await vincular();
    if (!primeiro.ok || !segundo.ok) throw new Error("vínculo falhou");

    const agora = new Date();
    expect(await tabletDoToken(db, primeiro.token, agora)).toBeNull();
    expect(await tabletDoToken(db, segundo.token, agora)).toMatchObject({ tabletId: c.tabletId });
    const motivos = await todos<{ revogado_motivo: string | null }>(
      `select revogado_motivo from tablet_vinculo where tablet_id = '${c.tabletId}' order by vinculado_em, id`,
    );
    expect(motivos.map((m) => m.revogado_motivo).sort()).toEqual([null, "substituido"].sort());
  });

  it("gerar novo ID troca o código, revoga o vínculo e o código antigo deixa de vincular (CA5)", async () => {
    const c = await criar("TESTE Novo ID", "mon");
    if (!c.ok) throw new Error(c.erro);
    const v = await db.transaction((tx) => vincularAparelho(tx, { codigo: c.codigo, usuarioId: admin, origem: { ip: "9.9.9.9" } }));
    if (!v.ok) throw new Error(v.erro);

    const novo = await db.transaction((tx) => gerarNovoCodigoNoBanco(tx, c.tabletId, autor()));
    if (!novo.ok) throw new Error(novo.erro);
    expect(novo.codigo).not.toBe(c.codigo);
    expect(novo.codigo).toMatch(/^TAB-MONT-\d{2,}$/);
    expect(await tabletDoToken(db, v.token, new Date())).toBeNull();
    expect(
      (await um<{ revogado_motivo: string }>(`select revogado_motivo from tablet_vinculo where tablet_id = '${c.tabletId}'`))
        .revogado_motivo,
    ).toBe("novo_codigo");
    expect(
      await db.transaction((tx) => vincularAparelho(tx, { codigo: c.codigo, usuarioId: admin, origem: { ip: "9.9.9.9" } })),
    ).toEqual({ ok: false, erro: "nao_encontrado" });
    expect(
      await db.transaction((tx) => vincularAparelho(tx, { codigo: novo.codigo, usuarioId: admin, origem: { ip: "9.9.9.9" } })),
    ).toMatchObject({ ok: true });
  });

  it("desvincular revoga mantendo o código; sem vínculo dá erro próprio (CA5)", async () => {
    const c = await criar("TESTE Desvincular", "inj");
    if (!c.ok) throw new Error(c.erro);
    expect(await db.transaction((tx) => desvincularTabletNoBanco(tx, c.tabletId, autor()))).toEqual({
      ok: false,
      erro: "sem_vinculo",
    });
    await db.transaction((tx) => vincularAparelho(tx, { codigo: c.codigo, usuarioId: admin, origem: { ip: "10.1.1.1" } }));
    expect((await linhasDeTablets(db)).find((t) => t.id === c.tabletId)?.situacao).toBe("Vinculado");

    expect(await db.transaction((tx) => desvincularTabletNoBanco(tx, c.tabletId, autor()))).toEqual({ ok: true });
    const t = await um<{ codigo: string }>(`select codigo from tablet where id = '${c.tabletId}'`);
    expect(t.codigo).toBe(c.codigo);
    expect(
      (await um<{ revogado_motivo: string }>(`select revogado_motivo from tablet_vinculo where tablet_id = '${c.tabletId}'`))
        .revogado_motivo,
    ).toBe("desvinculado_admin");
    expect((await linhasDeTablets(db)).find((t) => t.id === c.tabletId)?.situacao).toBe("Aguardando vínculo");
  });

  it("Usar outro ID revoga o próprio vínculo (usar_outro_id)", async () => {
    const c = await criar("TESTE Outro ID", "tes");
    if (!c.ok) throw new Error(c.erro);
    const v = await db.transaction((tx) => vincularAparelho(tx, { codigo: c.codigo, usuarioId: admin, origem: { ip: "10.2.2.2" } }));
    if (!v.ok) throw new Error(v.erro);
    const aparelho = await tabletDoToken(db, v.token, new Date());
    if (!aparelho) throw new Error("sem aparelho");
    await db.transaction((tx) => desvincularAparelho(tx, { aparelho }));
    expect(await tabletDoToken(db, v.token, new Date())).toBeNull();
    const linha = await um<Record<string, unknown>>(
      `select ator, tablet_id from registro_acao where acao = 'tablet.desvinculado' and entidade_id = '${c.tabletId}'`,
    );
    expect(linha).toEqual({ ator: "tablet", tablet_id: c.tabletId });
  });

  it("toda ação de tablet grava autor e antes/depois (CA8)", async () => {
    const linhas = await todos<{ acao: string; usuario_id: string | null; tablet_id: string | null; depois: unknown }>(
      "select acao, usuario_id, tablet_id, depois from registro_acao where entidade = 'tablet'",
    );
    for (const acao of ["tablet.criado", "tablet.editado", "tablet.codigo_regenerado", "tablet.vinculado", "tablet.desvinculado"]) {
      const da = linhas.filter((l) => l.acao === acao);
      expect(da.length, acao).toBeGreaterThan(0);
      for (const l of da) {
        expect(l.usuario_id ?? l.tablet_id, acao).not.toBeNull();
        expect(l.depois, acao).not.toBeNull();
      }
    }
  });
});

describe("cadastro de usuários (SCRUM-43)", () => {
  it("cria com hash, recusa senha curta e senha que casa com outro ativo (CA2, CA6)", async () => {
    const curta = await db.transaction((tx) => criarUsuarioNoBanco(tx, { nome: "TESTE A", papel: "rh", senha: "1234567" }, autor()));
    expect(curta).toEqual({ ok: false, erro: "senha_curta" });
    const repetida = await db.transaction((tx) =>
      criarUsuarioNoBanco(tx, { nome: "TESTE A", papel: "rh", senha: SENHA_ADMIN }, autor()),
    );
    expect(repetida).toEqual({ ok: false, erro: "senha_repetida" });
    expect(
      await db.transaction((tx) => criarUsuarioNoBanco(tx, { nome: " ", papel: "rh", senha: "12345678" }, autor())),
    ).toEqual({ ok: false, erro: "nome_vazio" });
    expect(
      await db.transaction((tx) => criarUsuarioNoBanco(tx, { nome: "TESTE A", papel: "dono", senha: "12345678" }, autor())),
    ).toEqual({ ok: false, erro: "papel_invalido" });

    const ok = await db.transaction((tx) =>
      criarUsuarioNoBanco(tx, { nome: "  TESTE Ana  ", papel: "rh", senha: "senha-da-ana" }, autor()),
    );
    if (!ok.ok) throw new Error(ok.erro);
    const u = await um<{ nome: string; senha_hash: string; criado_por: string }>(
      `select nome, senha_hash, criado_por from usuario where id = '${ok.usuarioId}'`,
    );
    expect(u.nome).toBe("TESTE Ana");
    expect(u.criado_por).toBe(admin);
    expect(u.senha_hash).toMatch(/^\$argon2id\$/);
    const entrou = await db.transaction((tx) => autenticarPorSenha(tx, { senha: "senha-da-ana", origem: { ip: "11.1.1.1" } }));
    expect(entrou).toMatchObject({ ok: true, usuario: { id: ok.usuarioId, papel: "rh" } });
    expect(JSON.stringify(await todos("select * from registro_acao"))).not.toContain("senha-da-ana");
  });

  it("senha acima de 256 caracteres é recusada ao criar e ao redefinir, e no login nem é comparada", async () => {
    const longa = "x".repeat(257);
    expect(
      await db.transaction((tx) => criarUsuarioNoBanco(tx, { nome: "TESTE Longa", papel: "rh", senha: longa }, autor())),
    ).toEqual({ ok: false, erro: "senha_longa" });
    const teto = "y".repeat(256);
    const criado = await db.transaction((tx) =>
      criarUsuarioNoBanco(tx, { nome: "TESTE Teto", papel: "rh", senha: teto }, autor()),
    );
    if (!criado.ok) throw new Error(criado.erro);
    expect(
      await db.transaction((tx) => redefinirSenhaNoBanco(tx, { usuarioId: criado.usuarioId, senha: longa }, autor())),
    ).toEqual({ ok: false, erro: "senha_longa" });
    const ip = { ip: "12.1.1.1" };
    expect(await db.transaction((tx) => autenticarPorSenha(tx, { senha: teto, origem: ip }))).toMatchObject({ ok: true });
    expect(await db.transaction((tx) => autenticarPorSenha(tx, { senha: longa, origem: ip }))).toEqual({
      ok: false,
      erro: "senha_incorreta",
    });
  });

  it("redefinir senha sobe a versão, a antiga para de funcionar e grava sem a senha (CA3)", async () => {
    const criado = await db.transaction((tx) =>
      criarUsuarioNoBanco(tx, { nome: "TESTE Bruno", papel: "rh", senha: "senha-antiga-bruno" }, autor()),
    );
    if (!criado.ok) throw new Error(criado.erro);
    expect(
      await db.transaction((tx) => redefinirSenhaNoBanco(tx, { usuarioId: criado.usuarioId, senha: SENHA_ADMIN }, autor())),
    ).toEqual({ ok: false, erro: "senha_repetida" });
    // A própria senha atual não conta como "de outro usuário".
    expect(
      await db.transaction((tx) =>
        redefinirSenhaNoBanco(tx, { usuarioId: criado.usuarioId, senha: "senha-nova-bruno" }, autor()),
      ),
    ).toEqual({ ok: true });
    const u = await um<{ senha_versao: number }>(`select senha_versao from usuario where id = '${criado.usuarioId}'`);
    expect(u.senha_versao).toBe(2);
    const ip = { ip: "12.1.1.1" };
    expect(await db.transaction((tx) => autenticarPorSenha(tx, { senha: "senha-antiga-bruno", origem: ip }))).toMatchObject({
      ok: false,
    });
    expect(await db.transaction((tx) => autenticarPorSenha(tx, { senha: "senha-nova-bruno", origem: ip }))).toMatchObject({
      ok: true,
      usuario: { senhaVersao: 2 },
    });
    const linha = await um<Record<string, unknown>>(
      `select antes, depois, usuario_id from registro_acao where acao = 'usuario.senha_trocada' and entidade_id = '${criado.usuarioId}'`,
    );
    expect(linha).toEqual({ antes: { versao: 1 }, depois: { versao: 2 }, usuario_id: admin });
    expect(
      await db.transaction((tx) =>
        redefinirSenhaNoBanco(tx, { usuarioId: "00000000-0000-0000-0000-000000000000", senha: "12345678x" }, autor()),
      ),
    ).toEqual({ ok: false, erro: "nao_encontrado" });
  });

  it("não desativa a si mesmo nem o último admin ativo (CA4)", async () => {
    expect(await db.transaction((tx) => desativarUsuarioNoBanco(tx, admin, autor()))).toEqual({
      ok: false,
      erro: "a_si_mesmo",
    });
    // Outro admin tentando desativar o único admin ativo.
    const outro = await db.transaction((tx) =>
      criarUsuarioNoBanco(tx, { nome: "TESTE Admin 2", papel: "admin", senha: "senha-admin-dois" }, autor()),
    );
    if (!outro.ok) throw new Error(outro.erro);
    expect(await db.transaction((tx) => desativarUsuarioNoBanco(tx, outro.usuarioId, autor()))).toEqual({ ok: true });
    expect(
      await db.transaction((tx) => desativarUsuarioNoBanco(tx, admin, { usuarioId: outro.usuarioId })),
    ).toEqual({ ok: false, erro: "ultimo_admin" });
    const linha = await um<Record<string, unknown>>(
      `select antes, depois from registro_acao where acao = 'usuario.desativado' and entidade_id = '${outro.usuarioId}'`,
    );
    expect(linha).toEqual({ antes: { ativo: true }, depois: { ativo: false } });
  });

  it("a lista de usuários traz ativos e desativados, sem o hash", async () => {
    const lista = await adminUsuarios(db);
    expect(lista.find((u) => u.id === admin)).toMatchObject({ papel: "admin", ativo: true });
    expect(lista.some((u) => !u.ativo)).toBe(true);
    expect(JSON.stringify(lista)).not.toContain("argon2");
  });
});
