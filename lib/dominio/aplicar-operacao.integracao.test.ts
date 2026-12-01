// Porta de escrita do tablet (SCRUM-38) contra o banco das migrations, num PGlite em memória.
// Tablets e tokens de teste; nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { hashDoToken } from "../auth/token-tablet";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import type { ItemFila } from "../validacao/sync";
import { type Banco, sincronizar } from "./aplicar-operacao";
import { aplicarCorrecaoDoLote } from "./correcoes-lote";
import { lerDadosDoHistorico } from "../consultas/historico";
import { lotesDoDia } from "./historico";

const { pg, db } = novoBancoDeTeste();
const banco = ((fn) => db.transaction(fn as never)) as Banco;

const DIA = "2026-11-27";
const AGORA = new Date("2026-11-27T18:36:00Z"); // 15:36 em São Paulo
const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];
const todos = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows;
const contar = async (consulta: string) => (await um<{ n: number }>(`select count(*)::int as n from ${consulta}`)).n;
const versao = async (setor: string) =>
  Number((await um<{ v: string }>(`select versao as v from setor_estado where setor_id = '${setor}'`)).v);

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
let seq = 0;

const TOKEN = { inj: "token-injetora", mon: "token-montagem", tes: "token-teste", rev: "token-revogado" };
const REVOGADO_EM = new Date("2026-11-27T17:00:00Z");

/** Um envio com o relógio do aparelho certo. */
function enviar(token: string | null, itens: unknown[], opcoes: { agora?: Date; enviadoEm?: Date } = {}) {
  const agora = opcoes.agora ?? AGORA;
  return sincronizar(banco, {
    token,
    agora,
    corpo: { enviadoEm: (opcoes.enviadoEm ?? agora).toISOString(), appVersao: "teste", itens },
  });
}

type Registro = Extract<ItemFila, { tipo: "registro" }>["dados"];
function registro(setor: ItemFila["setor"], dados: Partial<Registro> & Pick<Registro, "tipoRegistro">, em = AGORA) {
  const quantidade = dados.quantidade ?? 1;
  return {
    id: uuid(),
    seq: ++seq,
    setor,
    tipo: "registro" as const,
    ocorridoEm: em.toISOString(),
    dados: {
      registroId: uuid(),
      quantidade,
      natureza: quantidade === 1 ? ("toque" as const) : ("ajuste" as const),
      medidaId: 2,
      ...dados,
    },
  };
}

const desfazer = (setor: ItemFila["setor"], alvoId: string, em = AGORA) => ({
  id: uuid(),
  seq: ++seq,
  setor,
  tipo: "registro.desfazer" as const,
  ocorridoEm: em.toISOString(),
  dados: { registroId: uuid(), alvoId },
});

const fecharLote = (setor: ItemFila["setor"], loteId: string, novaMedidaId: number, em = AGORA) => ({
  id: uuid(),
  seq: ++seq,
  setor,
  tipo: "lote.fechar" as const,
  ocorridoEm: em.toISOString(),
  dados: { loteId, novoLoteId: uuid(), novaMedidaId },
});

let admin: string;
const tablets: Record<string, string> = {};

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: AGORA });
  ({ id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'"));
  const cadastro = [
    ["inj", "inj", "TAB-INJE-01", 1, null],
    ["mon", "mon", "TAB-MONT-02", 2, null],
    ["tes", "tes", "TAB-TEST-03", 3, null],
    ["rev", "inj", "TAB-INJE-04", 4, REVOGADO_EM.toISOString()],
  ] as const;
  for (const [chave, setor, codigo, seqCodigo, revogado] of cadastro) {
    const { id } = await um<{ id: string }>(`
      insert into tablet (nome, setor_id, codigo, codigo_seq, criado_por)
      values ('Tablet ${codigo}', '${setor}', '${codigo}', ${seqCodigo}, '${admin}') returning id`);
    tablets[chave] = id;
    await pg.exec(`
      insert into tablet_vinculo (tablet_id, token_hash, revogado_em, revogado_motivo)
      values ('${id}', '${hashDoToken(TOKEN[chave])}', ${revogado ? `'${revogado}'` : "null"},
              ${revogado ? "'desvinculado_admin'" : "null"})`);
  }
}, 60_000);

afterAll(() => pg.close());

describe("registro e idempotência (CA1, CA2)", () => {
  const loteId = uuid();
  let itens: ReturnType<typeof registro>[];

  it("três +1 de inj_boa2 criam três linhas, a jornada e sobem a versão (CA1)", async () => {
    const antes = await versao("inj");
    itens = [1, 2, 3].map(() => registro("inj", { tipoRegistro: "inj_boa2", loteId }));
    const saida = await enviar(TOKEN.inj, itens);

    expect(saida.status).toBe(200);
    expect("resultados" in saida.corpo && saida.corpo.resultados).toEqual(
      itens.map((i) => ({ id: i.id, resultado: "aplicada" })),
    );
    const linhas = await todos<Record<string, unknown>>(
      `select *, dia::text as dia_texto from registro_producao where lote_id = '${loteId}' order by ocorrido_em`,
    );
    expect(linhas).toHaveLength(3);
    for (const l of linhas) {
      expect(l).toMatchObject({
        placas: 1,
        ciclos: 2,
        origem: "tablet",
        natureza: "toque",
        tablet_id: tablets.inj,
        dia_texto: DIA,
        desvio_relogio_ms: null,
      });
    }
    const jornada = await um<{ aberta_em: Date }>(`select * from jornada where setor_id = 'inj' and dia = '${DIA}'`);
    expect(jornada.aberta_em).toEqual(AGORA);
    expect(await versao("inj")).toBe(antes + 3);
    expect(await um(`select id, medida_id, sequencia from lote where id = '${loteId}'`)).toMatchObject({
      medida_id: 2,
      sequencia: 1,
    });
  });

  it("reenviar o mesmo envelope não cria nada e devolve os mesmos resultados (CA2)", async () => {
    const antes = await versao("inj");
    const saida = await enviar(TOKEN.inj, itens);
    expect("resultados" in saida.corpo && saida.corpo.resultados).toEqual(
      itens.map((i) => ({ id: i.id, resultado: "aplicada" })),
    );
    expect(await contar(`registro_producao where lote_id = '${loteId}'`)).toBe(3);
    expect(await versao("inj")).toBe(antes);
  });

  it("o mesmo registro com outro id de item também não duplica", async () => {
    const repetido = { ...registro("inj", { tipoRegistro: "inj_boa2", loteId }), dados: itens[0].dados };
    await enviar(TOKEN.inj, [repetido]);
    expect(await contar(`registro_producao where lote_id = '${loteId}'`)).toBe(3);
  });

  it("a resposta traz a hora do servidor e a versão do setor", async () => {
    const saida = await enviar(TOKEN.inj, []);
    expect(saida.corpo).toMatchObject({
      resultados: [],
      agoraServidor: AGORA.toISOString(),
      versao: `${DIA}:${await versao("inj")}`,
    });
  });
});

describe("−1, desfazer e piso (CA3, CA4)", () => {
  it("−1 com saldo grava um ajuste; −1 sem saldo é rejeitado sem_saldo (CA3)", async () => {
    const lote = await um<{ id: string }>("select id from lote where setor_id = 'inj' and fechado_em is null");
    const comSaldo = registro("inj", { tipoRegistro: "inj_boa2", quantidade: -1, loteId: lote.id });
    const semSaldo = registro("inj", { tipoRegistro: "inj_vazio", quantidade: -1, loteId: lote.id });
    const saida = await enviar(TOKEN.inj, [comSaldo, semSaldo]);

    expect("resultados" in saida.corpo && saida.corpo.resultados).toEqual([
      { id: comSaldo.id, resultado: "aplicada" },
      { id: semSaldo.id, resultado: "rejeitada", motivo: "sem_saldo" },
    ]);
    expect(await um(`select * from registro_producao where id = '${comSaldo.dados.registroId}'`)).toMatchObject({
      natureza: "ajuste",
      quantidade: -1,
      placas: -1,
      ciclos: -2,
    });
    expect(await contar(`registro_producao where id = '${semSaldo.dados.registroId}'`)).toBe(0);
  });

  it("desfazer grava a linha contrária apontando o alvo; o segundo desfazer é rejeitado (CA4)", async () => {
    const lote = await um<{ id: string }>("select id from lote where setor_id = 'inj' and fechado_em is null");
    const toque = registro("inj", { tipoRegistro: "inj_perda_cab_meio", loteId: lote.id });
    await enviar(TOKEN.inj, [toque]);

    const primeiro = desfazer("inj", toque.dados.registroId);
    const segundo = desfazer("inj", toque.dados.registroId);
    const saida = await enviar(TOKEN.inj, [primeiro, segundo]);
    expect("resultados" in saida.corpo && saida.corpo.resultados).toEqual([
      { id: primeiro.id, resultado: "aplicada" },
      { id: segundo.id, resultado: "rejeitada", motivo: "ja_desfeito" },
    ]);
    expect(await um(`select * from registro_producao where id = '${primeiro.dados.registroId}'`)).toMatchObject({
      natureza: "desfazer",
      estorna_id: toque.dados.registroId,
      quantidade: -1,
      ciclos: -1,
      lote_id: lote.id,
    });
    expect(await contar(`registro_producao where estorna_id = '${toque.dados.registroId}'`)).toBe(1);
  });

  it("desfazer de um toque que não chegou porque foi rejeitado no mesmo envio é dependente", async () => {
    const lote = await um<{ id: string }>("select id from lote where setor_id = 'inj' and fechado_em is null");
    const semSaldo = registro("inj", { tipoRegistro: "inj_boa1", quantidade: -1, loteId: lote.id });
    const dependente = desfazer("inj", semSaldo.dados.registroId);
    const saida = await enviar(TOKEN.inj, [semSaldo, dependente]);
    expect("resultados" in saida.corpo && saida.corpo.resultados.map((r) => "motivo" in r && r.motivo)).toEqual([
      "sem_saldo",
      "depende_de_rejeitada",
    ]);
  });
});

describe("lote.fechar (CA5)", () => {
  it("com medida nova fecha com troca_medida e deixa um lote aberto, na medida nova; reenviar não abre outro", async () => {
    const aberto = await um<{ id: string }>("select id from lote where setor_id = 'inj' and fechado_em is null");
    const item = fecharLote("inj", aberto.id, 3);
    const saida = await enviar(TOKEN.inj, [item]);
    expect("resultados" in saida.corpo && saida.corpo.resultados).toEqual([{ id: item.id, resultado: "aplicada" }]);

    expect(await um(`select motivo_fechamento, fechado_por_tablet_id from lote where id = '${aberto.id}'`)).toEqual({
      motivo_fechamento: "troca_medida",
      fechado_por_tablet_id: tablets.inj,
    });
    const abertos = await todos<{ id: string; medida_id: number; sequencia: number }>(
      "select id, medida_id, sequencia from lote where setor_id = 'inj' and fechado_em is null",
    );
    expect(abertos).toEqual([{ id: item.dados.novoLoteId, medida_id: 3, sequencia: 2 }]);
    expect(await contar(`registro_acao where acao = 'lote.fechado' and entidade_id = '${aberto.id}'`)).toBe(1);

    await enviar(TOKEN.inj, [item]);
    await enviar(TOKEN.inj, [{ ...item, id: uuid() }]);
    expect(await contar(`lote where setor_id = 'inj' and dia = '${DIA}'`)).toBe(2);
    expect(await contar("lote where setor_id = 'inj' and fechado_em is null")).toBe(1);
  });

  it("um toque no lote que acabou de fechar, depois do fechamento, entra no lote aberto de mesma medida", async () => {
    const fechado = await um<{ id: string }>("select id from lote where setor_id = 'inj' and motivo_fechamento = 'troca_medida'");
    const aberto = await um<{ id: string }>("select id from lote where setor_id = 'inj' and fechado_em is null");
    const depois = new Date(AGORA.getTime() + 60_000);
    const atrasado = registro("inj", { tipoRegistro: "inj_boa2", loteId: fechado.id, medidaId: 3 }, depois);
    await enviar(TOKEN.inj, [atrasado], { agora: depois });
    expect(await um(`select lote_id, medida_id from registro_producao where id = '${atrasado.dados.registroId}'`)).toEqual({
      lote_id: aberto.id,
      medida_id: 3,
    });
  });

  it("toque de medida diferente da do lote aberto entra no mesmo lote, com a medida dele (trocar não fecha)", async () => {
    const aberto = await um<{ id: string }>("select id from lote where setor_id = 'inj' and fechado_em is null");
    const item = registro("inj", { tipoRegistro: "inj_boa2", medidaId: 1, loteId: aberto.id });
    const saida = await enviar(TOKEN.inj, [item]);
    expect("resultados" in saida.corpo && saida.corpo.resultados[0]).toMatchObject({ resultado: "aplicada" });
    expect(await um(`select lote_id, medida_id from registro_producao where id = '${item.dados.registroId}'`)).toEqual({
      lote_id: aberto.id,
      medida_id: 1,
    });
  });

  it("lote.fechar de um lote que não é o aberto é rejeitado, e o toque no lote novo dele é dependente", async () => {
    const outro = fecharLote("inj", uuid(), 4);
    const noNovo = registro("inj", { tipoRegistro: "inj_boa2", loteId: outro.dados.novoLoteId, medidaId: 4 });
    const saida = await enviar(TOKEN.inj, [outro, noNovo]);
    expect("resultados" in saida.corpo && saida.corpo.resultados.map((r) => "motivo" in r && r.motivo)).toEqual([
      "lote_fechado",
      "depende_de_rejeitada",
    ]);
  });
});

describe("acesso e revogação (CA6)", () => {
  const contarRegistros = () => contar("registro_producao");

  it("sem token ou com token desconhecido: 401 e nada gravado", async () => {
    const antes = await contarRegistros();
    const antesOps = await contar("operacao_tablet");
    for (const token of [null, "token-que-nao-existe"]) {
      const saida = await enviar(token, [registro("inj", { tipoRegistro: "inj_boa2" })]);
      expect(saida).toMatchObject({ status: 401, corpo: { erro: "sem_tablet" } });
    }
    expect(await contarRegistros()).toBe(antes);
    expect(await contar("operacao_tablet")).toBe(antesOps);
  });

  it("token revogado: 401 tablet_revogado; os toques depois da revogação são rejeitados, os de antes entram", async () => {
    const antes = await contarRegistros();
    const depois = registro("inj", { tipoRegistro: "inj_boa2", medidaId: 3 });
    const saida = await enviar(TOKEN.rev, [depois]);
    expect(saida.status).toBe(401);
    expect(saida.corpo).toMatchObject({
      erro: "tablet_revogado",
      resultados: [{ id: depois.id, resultado: "rejeitada", motivo: "tablet_revogado" }],
    });
    expect(await contarRegistros()).toBe(antes);
    expect(await um(`select resultado, motivo_rejeicao from operacao_tablet where id = '${depois.id}'`)).toEqual({
      resultado: "rejeitada",
      motivo_rejeicao: "tablet_revogado",
    });

    const antesDaRevogacao = registro(
      "inj",
      { tipoRegistro: "inj_boa2", medidaId: 3 },
      new Date(REVOGADO_EM.getTime() - 60_000),
    );
    const saida2 = await enviar(TOKEN.rev, [antesDaRevogacao]);
    expect("resultados" in saida2.corpo && saida2.corpo.resultados[0]).toEqual({
      id: antesDaRevogacao.id,
      resultado: "aplicada",
    });
    expect(await contarRegistros()).toBe(antes + 1);
  });

  it("item de outro setor é rejeitado outro_setor e não grava registro", async () => {
    const antes = await contarRegistros();
    const item = registro("inj", { tipoRegistro: "inj_boa2", medidaId: 3 });
    const saida = await enviar(TOKEN.mon, [item]);
    expect("resultados" in saida.corpo && saida.corpo.resultados[0]).toMatchObject({ motivo: "outro_setor" });
    expect(await contarRegistros()).toBe(antes);
  });

  it("envelope malformado: 400; item malformado: rejeitado dado_invalido e guardado", async () => {
    expect(await sincronizar(banco, { token: TOKEN.inj, corpo: { itens: "x" }, agora: AGORA })).toMatchObject({
      status: 400,
    });
    const ruim = { id: uuid(), seq: ++seq, setor: "inj", tipo: "registro", ocorridoEm: AGORA.toISOString(), dados: {} };
    const saida = await enviar(TOKEN.inj, [ruim]);
    expect("resultados" in saida.corpo && saida.corpo.resultados[0]).toEqual({
      id: ruim.id,
      resultado: "rejeitada",
      motivo: "dado_invalido",
    });
    expect(await um(`select tipo, payload from operacao_tablet where id = '${ruim.id}'`)).toEqual({
      tipo: "registro",
      payload: ruim,
    });
  });
});

describe("dia e relógio (CA7)", () => {
  it("toque às 23:50 de ontem em São Paulo, enviado hoje, entra no dia de ontem e invalida ontem", async () => {
    const item = registro("inj", { tipoRegistro: "inj_boa2", medidaId: 3 }, new Date("2026-11-27T02:50:00Z"));
    const saida = await enviar(TOKEN.inj, [item]);
    expect("resultados" in saida.corpo && saida.corpo.resultados[0]).toMatchObject({ resultado: "aplicada" });
    const linha = await um<{ dia: string; lote_id: string }>(
      `select dia::text as dia, lote_id from registro_producao where id = '${item.dados.registroId}'`,
    );
    expect(linha.dia).toBe("2026-11-26");
    // O lote de hoje continua aberto; o de ontem nasce já fechado.
    expect(await um(`select dia::text as dia, fechado_em is not null as fechado from lote where id = '${linha.lote_id}'`)).toEqual({
      dia: "2026-11-26",
      fechado: true,
    });
    expect(await contar("lote where setor_id = 'inj' and fechado_em is null")).toBe(1);
    expect(saida.invalidar).toEqual(["dia:inj:2026-11-26", "mes:inj:2026-11"]);
  });

  it("relógio do aparelho 10 min atrasado: a hora é corrigida e o desvio fica gravado", async () => {
    const atrasado = new Date(AGORA.getTime() - 10 * 60_000);
    const item = registro("inj", { tipoRegistro: "inj_boa2", medidaId: 3 }, new Date(atrasado.getTime() - 5_000));
    await enviar(TOKEN.inj, [item], { enviadoEm: atrasado });
    expect(
      await um(`select ocorrido_em, desvio_relogio_ms from registro_producao where id = '${item.dados.registroId}'`),
    ).toEqual({ ocorrido_em: new Date(AGORA.getTime() - 5_000), desvio_relogio_ms: 600_000 });
  });
});

describe("Montagem e Teste", () => {
  it("Montagem: mesa sem operadora rejeita; com operadora e medida copia as duas", async () => {
    const mesa = await um<{ id: string }>("select id from mesa where numero = 1");
    const semConfig = registro("mon", { tipoRegistro: "mon_placa", mesaId: mesa.id });
    const r1 = await enviar(TOKEN.mon, [semConfig]);
    expect("resultados" in r1.corpo && r1.corpo.resultados[0]).toMatchObject({ motivo: "mesa_sem_configuracao" });

    const { id: ana } = await um<{ id: string }>("insert into operadora (nome) values ('Ana') returning id");
    await pg.exec(`update mesa set operadora_id = '${ana}', medida_id = 4 where id = '${mesa.id}'`);
    const toque = registro("mon", { tipoRegistro: "mon_placa", mesaId: mesa.id, medidaId: 1 });
    const menos = registro("mon", { tipoRegistro: "mon_placa", mesaId: mesa.id, quantidade: -1 });
    const semSaldo = registro("mon", { tipoRegistro: "mon_placa", mesaId: mesa.id, quantidade: -1 });
    const r2 = await enviar(TOKEN.mon, [toque, menos, semSaldo]);
    expect("resultados" in r2.corpo && r2.corpo.resultados.map((r) => r.resultado)).toEqual([
      "aplicada",
      "aplicada",
      "rejeitada",
    ]);
    expect(await um(`select operadora_id, medida_id, lote_id, placas from registro_producao where id = '${toque.dados.registroId}'`)).toEqual({
      operadora_id: ana,
      medida_id: 4,
      lote_id: null,
      placas: 1,
    });
  });

  it("Teste: pacote grava quantidade × placas do pacote; sem placas do pacote é dado_invalido", async () => {
    const lote = uuid();
    const pacote = registro("tes", { tipoRegistro: "tes_pacote", loteId: lote, placasNoPacote: 8 });
    const semPlacas = registro("tes", { tipoRegistro: "tes_pacote", loteId: lote });
    const saida = await enviar(TOKEN.tes, [pacote, semPlacas]);
    expect("resultados" in saida.corpo && saida.corpo.resultados.map((r) => r.resultado)).toEqual(["aplicada", "rejeitada"]);
    expect(await um(`select placas, quantidade, lote_id from registro_producao where id = '${pacote.dados.registroId}'`)).toEqual({
      placas: 8,
      quantidade: 1,
      lote_id: lote,
    });
  });
});

describe("operacao_tablet (CA8)", () => {
  it("todo item recebido de um tablet conhecido está em operacao_tablet com o resultado", async () => {
    const semResultado = await contar("operacao_tablet where resultado is null");
    expect(semResultado).toBe(0);
    const linhas = await todos<{ resultado: string; payload: { id: string } }>(
      "select resultado, payload from operacao_tablet",
    );
    expect(linhas.length).toBeGreaterThan(20);
    for (const l of linhas) expect(["aplicada", "rejeitada"]).toContain(l.resultado);
    // Cada registro de tablet veio de uma operação aplicada.
    expect(
      await contar(`registro_producao r where origem = 'tablet' and not exists (
        select 1 from operacao_tablet o where o.resultado = 'aplicada'
          and (o.payload->'dados'->>'registroId')::uuid = r.id)`),
    ).toBe(0);
  });
});

describe("estoque do pacote e −1 de pacote (SCRUM-58, SCRUM-56 CA3, SCRUM-59 CA2)", () => {
  // Um minuto depois dos outros testes: os pacotes daqui são os últimos do lote.
  const AGORA2 = new Date(AGORA.getTime() + 60_000);
  const enviarTes = (itens: unknown[]) => enviar(TOKEN.tes, itens, { agora: AGORA2 });
  const motivos = async (saida: ReturnType<typeof enviar>) => {
    const s = await saida;
    return "resultados" in s.corpo ? s.corpo.resultados.map((r) => ("motivo" in r ? r.motivo : r.resultado)) : [];
  };
  const fisico = async (medidaId = 2) =>
    (await um<{ n: number }>(`select coalesce(sum(pacotes), 0)::int as n from estoque_movimento where medida_id = ${medidaId}`)).n;
  const movimento = (registroId: string) =>
    um<Record<string, unknown>>(
      `select tipo, medida_id, pacotes, placas, reservado, tablet_id from estoque_movimento where registro_id = '${registroId}'`,
    );
  let loteId: string;
  let p8: ReturnType<typeof registro>;
  let p10: ReturnType<typeof registro>;

  it("cada pacote grava uma entrada com as placas dele; reenviar não duplica (SCRUM-58 CA2)", async () => {
    ({ id: loteId } = await um<{ id: string }>("select id from lote where setor_id = 'tes' and fechado_em is null"));
    const antes = await fisico();
    p8 = registro("tes", { tipoRegistro: "tes_pacote", loteId, placasNoPacote: 8 }, new Date(AGORA2.getTime() - 2000));
    p10 = registro("tes", { tipoRegistro: "tes_pacote", loteId, placasNoPacote: 10 }, new Date(AGORA2.getTime() - 1000));
    expect(await motivos(enviarTes([p8, p10]))).toEqual(["aplicada", "aplicada"]);
    expect(await movimento(p8.dados.registroId)).toEqual({
      tipo: "entrada",
      medida_id: 2,
      pacotes: 1,
      placas: 8,
      reservado: 0,
      tablet_id: tablets.tes,
    });
    expect(await fisico()).toBe(antes + 2);

    expect(await motivos(enviarTes([p8]))).toEqual(["aplicada"]);
    expect(await contar(`estoque_movimento where registro_id = '${p8.dados.registroId}'`)).toBe(1);
    expect(await fisico()).toBe(antes + 2);
  });

  it("−1 de pacote tira o último pacote do lote, com as placas dele e estorna_id; o seguinte tira o anterior", async () => {
    const antes = await fisico();
    // Sem placasNoPacote: o servidor copia as do pacote estornado.
    const menos1 = registro("tes", { tipoRegistro: "tes_pacote", quantidade: -1, loteId });
    const menos2 = registro("tes", { tipoRegistro: "tes_pacote", quantidade: -1, loteId, placasNoPacote: 30 });
    expect(await motivos(enviarTes([menos1, menos2]))).toEqual(["aplicada", "aplicada"]);

    expect(await um(`select natureza, quantidade, placas, estorna_id from registro_producao where id = '${menos1.dados.registroId}'`)).toEqual({
      natureza: "ajuste",
      quantidade: -1,
      placas: -10,
      estorna_id: p10.dados.registroId,
    });
    expect(await um(`select placas, estorna_id from registro_producao where id = '${menos2.dados.registroId}'`)).toEqual({
      placas: -8,
      estorna_id: p8.dados.registroId,
    });
    expect(await movimento(menos1.dados.registroId)).toMatchObject({ tipo: "entrada", pacotes: -1, placas: -10 });
    expect(await fisico()).toBe(antes - 2);
  });

  it("desfazer de um pacote já tirado pelo −1 é ja_desfeito; desfazer do −1 devolve o pacote ao estoque e ao −1", async () => {
    expect(await motivos(enviarTes([desfazer("tes", p8.dados.registroId)]))).toEqual(["ja_desfeito"]);

    const ajuste = await um<{ id: string }>(
      `select id from registro_producao where estorna_id = '${p8.dados.registroId}' and natureza = 'ajuste'`,
    );
    const antes = await fisico();
    const volta = desfazer("tes", ajuste.id);
    expect(await motivos(enviarTes([volta]))).toEqual(["aplicada"]);
    expect(await um(`select quantidade, placas from registro_producao where id = '${volta.dados.registroId}'`)).toEqual({
      quantidade: 1,
      placas: 8,
    });
    expect(await movimento(volta.dados.registroId)).toMatchObject({ pacotes: 1, placas: 8 });
    expect(await fisico()).toBe(antes + 1);

    // O pacote de 8 voltou a valer: o próximo −1 tira ele de novo.
    const menos = registro("tes", { tipoRegistro: "tes_pacote", quantidade: -1, loteId });
    expect(await motivos(enviarTes([menos]))).toEqual(["aplicada"]);
    expect(await um(`select placas, estorna_id from registro_producao where id = '${menos.dados.registroId}'`)).toEqual({
      placas: -8,
      estorna_id: p8.dados.registroId,
    });
  });

  it("estoque físico que ficaria negativo recusa o −1 e o desfazer do pacote (sem_saldo), sem gravar nada", async () => {
    const novo = registro("tes", { tipoRegistro: "tes_pacote", loteId, placasNoPacote: 10 }, new Date(AGORA.getTime() + 2000));
    expect(await motivos(enviarTes([novo]))).toEqual(["aplicada"]);
    // O pacote saiu do estoque por um ajuste do RH (expedição, perda): o físico zera.
    await pg.exec(`insert into estoque_movimento (tipo, medida_id, pacotes, placas, motivo, usuario_id, ocorrido_em)
      values ('ajuste', 2, -${await fisico()}, 0, 'teste: zera o estoque', '${admin}', now())`);
    expect(await fisico()).toBe(0);

    const menos = registro("tes", { tipoRegistro: "tes_pacote", quantidade: -1, loteId });
    const desf = desfazer("tes", novo.dados.registroId);
    expect(await motivos(enviarTes([menos, desf]))).toEqual(["sem_saldo", "sem_saldo"]);
    expect(await contar(`registro_producao where id in ('${menos.dados.registroId}', '${desf.dados.registroId}')`)).toBe(0);
    expect(await fisico()).toBe(0);
  });

  it("−1 sem pacote no lote é sem_saldo; defeito não mexe no estoque", async () => {
    const lote = await um<{ id: string }>("select id from lote where setor_id = 'tes' and fechado_em is null");
    const fechar = fecharLote("tes", lote.id, 3);
    expect(await motivos(enviarTes([fechar]))).toEqual(["aplicada"]);
    const vazio = registro("tes", { tipoRegistro: "tes_pacote", quantidade: -1, loteId: fechar.dados.novoLoteId, medidaId: 3 });
    const defeito = registro("tes", { tipoRegistro: "tes_defeito_caninho", loteId: fechar.dados.novoLoteId, medidaId: 3 });
    expect(await motivos(enviarTes([vazio, defeito]))).toEqual(["sem_saldo", "aplicada"]);
    expect(await contar(`estoque_movimento where registro_id = '${defeito.dados.registroId}'`)).toBe(0);
  });
});

describe("trocar tamanho sem fechar, reabrir lote e reabrir dia", () => {
  const op = (setor: ItemFila["setor"], tipo: string, dados: unknown, em = AGORA) => ({
    id: uuid(),
    seq: ++seq,
    setor,
    tipo,
    ocorridoEm: em.toISOString(),
    dados,
  });
  const resultados = async (itens: unknown[]) => {
    const saida = await enviar(TOKEN.inj, itens);
    return "resultados" in saida.corpo ? saida.corpo.resultados.map((r) => ("motivo" in r ? r.motivo : r.resultado)) : [];
  };
  const abertoInj = () =>
    um<{ id: string; medida_id: number; sequencia: number }>(
      `select id, medida_id, sequencia from lote where setor_id = 'inj' and dia = '${DIA}' and fechado_em is null`,
    );

  it("lote.medida troca a medida do lote aberto sem fechar; o toque seguinte entra nele com a medida nova", async () => {
    const antes = await abertoInj();
    const novaMedida = antes.medida_id === 4 ? 2 : 4;
    expect(await resultados([op("inj", "lote.medida", { loteId: antes.id, medidaId: novaMedida })])).toEqual(["aplicada"]);
    expect(await abertoInj()).toEqual({ ...antes, medida_id: novaMedida });
    expect(await contar(`registro_acao where acao = 'lote.medida_alterada' and entidade_id = '${antes.id}'`)).toBe(1);

    const toque = registro("inj", { tipoRegistro: "inj_boa2", medidaId: novaMedida, loteId: antes.id });
    expect(await resultados([toque])).toEqual(["aplicada"]);
    expect(await um(`select lote_id, medida_id from registro_producao where id = '${toque.dados.registroId}'`)).toEqual({
      lote_id: antes.id,
      medida_id: novaMedida,
    });
  });

  it("lote.reabrir reabre o lote fechado e descarta o novo vazio; com registro no novo, recusa", async () => {
    const antes = await abertoInj();
    const fechar = fecharLote("inj", antes.id, antes.medida_id);
    expect(await resultados([fechar])).toEqual(["aplicada"]);
    const reabrir = op("inj", "lote.reabrir", { loteId: antes.id, loteAtualId: fechar.dados.novoLoteId });
    expect(await resultados([reabrir])).toEqual(["aplicada"]);
    expect(await abertoInj()).toEqual(antes);
    expect(await contar(`lote where id = '${fechar.dados.novoLoteId}'`)).toBe(0);
    expect(await contar(`registro_acao where acao = 'lote.reaberto' and entidade_id = '${antes.id}'`)).toBe(1);

    const fechar2 = fecharLote("inj", antes.id, antes.medida_id);
    const noNovo = registro("inj", { tipoRegistro: "inj_boa1", medidaId: antes.medida_id, loteId: fechar2.dados.novoLoteId });
    const reabrir2 = op("inj", "lote.reabrir", { loteId: antes.id, loteAtualId: fechar2.dados.novoLoteId });
    expect(await resultados([fechar2, noNovo, reabrir2])).toEqual(["aplicada", "aplicada", "lote_fechado"]);
    expect((await abertoInj()).id).toBe(fechar2.dados.novoLoteId);
  });

  it("jornada.reabrir desfaz o Fechar dia e reabre o lote que ele fechou", async () => {
    const antes = await abertoInj();
    const fechar = op("inj", "jornada.fechar", { dia: DIA, confirmouZero: true });
    expect(await resultados([fechar])).toEqual(["aplicada"]);
    expect(await um(`select motivo_fechamento from lote where id = '${antes.id}'`)).toEqual({ motivo_fechamento: "fim_do_dia" });

    expect(await resultados([op("inj", "jornada.reabrir", { dia: DIA })])).toEqual(["aplicada"]);
    expect(await um(`select fechada_em, fechamento from jornada where setor_id = 'inj' and dia = '${DIA}'`)).toEqual({
      fechada_em: null,
      fechamento: null,
    });
    expect(await abertoInj()).toEqual(antes);
  });

  it("corrigir o lote grava a diferença no lote (origem rh) e o histórico mostra o lote por medida", async () => {
    const l = await abertoInj();
    const boas = async (medidaId: number) =>
      (await um<{ n: number }>(
        `select coalesce(sum(quantidade), 0)::int as n from registro_producao where lote_id = '${l.id}' and medida_id = ${medidaId} and tipo in ('inj_boa2', 'inj_boa1')`,
      )).n;
    const atual = await boas(l.medida_id);
    const pedido = {
      id: uuid(),
      loteId: l.id,
      motivo: "contagem errada",
      totais: {
        inj: [
          {
            medidaId: l.medida_id,
            boas: atual + 5,
            vazios: 0,
            perdas: { inj_perda_cab_meio: 0, inj_perda_cab_total: 0, inj_perda_can_meio: 0, inj_perda_can_total: 0 },
          },
        ],
      },
    };
    const ctx = { usuarioId: admin, agora: AGORA, hoje: DIA };
    const r = await db.transaction((tx) => aplicarCorrecaoDoLote(tx as never, pedido, ctx));
    expect(r).toMatchObject({ ok: true, repetido: false, setorId: "inj", dia: DIA });
    expect(await boas(l.medida_id)).toBe(atual + 5);
    expect(await um(`select origem, natureza, lote_id from registro_producao where correcao_id = '${pedido.id}' and tipo = 'inj_boa2'`)).toEqual({
      origem: "rh",
      natureza: "correcao",
      lote_id: l.id,
    });
    const repetido = await db.transaction((tx) => aplicarCorrecaoDoLote(tx as never, pedido, ctx));
    expect(repetido).toMatchObject({ ok: true, repetido: true });

    const dados = await lerDadosDoHistorico("inj", DIA, DIA, db as never);
    const lotes = lotesDoDia(dados.lotes ?? [], DIA, dados.medidas);
    const doLote = lotes.find((x) => x.id === l.id)!;
    expect(doLote.porMedida.find((m) => m.medidaId === l.medida_id)?.porTipo.inj_boa2?.quantidade).toBeGreaterThanOrEqual(5);
    expect(lotes.map((x) => x.sequencia)).toEqual([...lotes.map((x) => x.sequencia)].sort((a, b) => a - b));
  });
});
