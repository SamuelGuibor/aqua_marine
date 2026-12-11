// Pulsos dos botões ESP32 (SCRUM-88) contra o banco das migrations, num PGlite em memória: CA2 a CA8 do card.
// Botão, operadora e mesas de teste; nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Banco, Tx } from "../auth/banco";
import { mudarAtivoDoBotaoNoBanco } from "../auth/cadastro-botoes";
import { gerarTokenDoBotao } from "../auth/token-botao";
import { type EstadoDoSetor, estadoDoSetor, estadoDoSetorSeMudou, lerConfigDoSetor } from "../consultas/setor";
import type { Leitor } from "../consultas/agora";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { aplicarOperacao } from "./aplicar-operacao";
import { idDoRegistroDoPulso, receberHeartbeat, receberPulsos } from "./pulsos";
import type { SetorId } from "./tablets";

const { pg, db } = novoBancoDeTeste();
const banco = ((fn) => db.transaction(fn as never)) as Banco;
const leitor = db as unknown as Leitor;

const SEGREDO = "segredo-so-de-teste-com-mais-de-32-caracteres";
const DIA = "2026-11-27";
const ONTEM = "2026-11-26";
const AGORA = new Date("2026-11-27T18:36:00Z"); // 15:36 em São Paulo
const depois = (ms: number) => new Date(AGORA.getTime() + ms);

const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];
const todos = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows;
const contar = async (consulta: string) => (await um<{ n: number }>(`select count(*)::int as n from ${consulta}`)).n;
const versao = async () => Number((await um<{ v: string }>("select versao as v from setor_estado where setor_id = 'mon'")).v);

let admin: string;
let operadora: string;
const mesas: Record<number, string> = {};

/** Um botão de teste na mesa (ou sem mesa), com o token da versão 1. */
async function novoBotao(mesa: number | null, extras = "") {
  const { id } = await um<{ id: string }>(`
    insert into botao_esp32 (nome, mesa_id, criado_por)
    values ('Botão de teste ${extras}', ${mesa === null ? "null" : `'${mesas[mesa]}'`}, '${admin}') returning id`);
  return { id, token: gerarTokenDoBotao(id, 1, SEGREDO) };
}

const enviar = (token: string | null, corpo: unknown, agora = AGORA) =>
  receberPulsos(banco, { token, corpo, segredo: SEGREDO, agora });

const resultados = (saida: Awaited<ReturnType<typeof enviar>>) => {
  if (saida.status !== 200) throw new Error(`HTTP ${saida.status}: ${JSON.stringify(saida.corpo)}`);
  return saida.corpo.resultados.map((r) => r.resultado);
};

const estado = (agora = AGORA) =>
  estadoDoSetor("mon", {
    agora,
    db: leitor,
    config: (s: SetorId, d: string) => lerConfigDoSetor(s, d, leitor),
  });

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: AGORA });
  ({ id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'"));
  for (const m of await todos<{ id: string; numero: number }>("select id, numero from mesa")) mesas[m.numero] = m.id;
  ({ id: operadora } = await um<{ id: string }>("insert into operadora (nome) values ('TESTE Ana') returning id"));
  // Mesas 1 a 4 configuradas; a 5 sem medida; a 6 sem operadora.
  await pg.exec(`
    update mesa set operadora_id = '${operadora}', medida_id = 2 where numero <= 4;
    update mesa set operadora_id = '${operadora}' where numero = 5;
    update mesa set medida_id = 2 where numero = 6;`);
});

afterAll(() => pg.close());

describe("pulso numa mesa configurada (CA2, CA3, CA8)", () => {
  let botao: { id: string; token: string };
  const corpo = [{ boot_id: 4_000_000_001, seq: 1, atraso_ms: 250 }];

  beforeAll(async () => {
    botao = await novoBotao(1, "A");
  });

  it("conta +1 na mesa, com a operadora e a medida vigentes e origem botão, ligado ao pulso", async () => {
    const antes = await estado();
    const saida = await enviar(botao.token, corpo);
    expect(saida.status).toBe(200);
    expect(saida.corpo).toEqual({
      ok: true,
      agoraServidor: AGORA.toISOString(),
      resultados: [{ boot_id: 4_000_000_001, seq: 1, resultado: "contou" }],
    });
    expect(saida.invalidar).toEqual([]);

    const pulso = await um<Record<string, unknown>>(`select * from pulso_esp32 where botao_id = '${botao.id}'`);
    const registroId = idDoRegistroDoPulso(botao.id, 4_000_000_001, 1);
    expect(pulso).toMatchObject({ resultado: "contou", registro_id: registroId, mesa_id: mesas[1], seq: 1 });
    expect(Number(pulso.boot_id)).toBe(4_000_000_001);
    expect(
      await um(`select setor_id, dia::text as dia, tipo, natureza, quantidade, placas, medida_id, mesa_id, operadora_id,
        origem, botao_id, tablet_id, usuario_id, ocorrido_em from registro_producao where id = '${registroId}'`),
    ).toMatchObject({
      setor_id: "mon",
      dia: DIA,
      tipo: "mon_placa",
      natureza: "toque",
      quantidade: 1,
      placas: 1,
      medida_id: 2,
      mesa_id: mesas[1],
      operadora_id: operadora,
      origem: "esp32",
      botao_id: botao.id,
      tablet_id: null,
      usuario_id: null,
      ocorrido_em: new Date(AGORA.getTime() - 250),
    });
    // A hora do pulso é a do aperto (chegada − atraso), no pulso e no botão.
    expect(pulso.ocorrido_em).toEqual(new Date(AGORA.getTime() - 250));
    expect(await um(`select ultimo_pulso_em from botao_esp32 where id = '${botao.id}'`)).toEqual({
      ultimo_pulso_em: new Date(AGORA.getTime() - 250),
    });
    expect(await um(`select origem from jornada where setor_id = 'mon' and dia = '${DIA}'`)).toEqual({ origem: "esp32" });

    // CA8: a versão da Montagem muda e a leitura seguinte já traz o número, a hora e o botão da mesa.
    const lido = (await estadoDoSetorSeMudou("mon", antes.versao, {
      agora: AGORA,
      db: leitor,
      config: (s: SetorId, d: string) => lerConfigDoSetor(s, d, leitor),
    })) as EstadoDoSetor;
    expect(lido.mesas?.[0]).toMatchObject({
      numero: 1,
      quantidade: 1,
      temBotao: true,
      ultimoEm: new Date(AGORA.getTime() - 250).toISOString(),
    });
    expect(lido.totais.valor).toBe(1);
  });

  it("a mesma chamada de novo é duplicada: nenhuma linha nova", async () => {
    const [pulsos, registros, v] = [await contar("pulso_esp32"), await contar("registro_producao"), await versao()];
    expect(resultados(await enviar(botao.token, corpo, depois(5_000)))).toEqual(["duplicado"]);
    expect(await contar("pulso_esp32")).toBe(pulsos);
    expect(await contar("registro_producao")).toBe(registros);
    expect(await versao()).toBe(v);
  });

  it("o mesmo número de sequência em outra ligação é outro aperto", async () => {
    expect(resultados(await enviar(botao.token, [{ boot_id: 7, seq: 1, atraso_ms: 0 }], depois(40_000)))).toEqual(["contou"]);
  });

  it("o −1 do tablet tira uma placa contada pelo botão", async () => {
    const { id: tabletId } = await um<{ id: string }>(`
      insert into tablet (nome, setor_id, codigo, codigo_seq, criado_por)
      values ('Tablet de teste', 'mon', 'TAB-MONT-01', 1, '${admin}') returning id`);
    const antes = (await estado(depois(41_000))).mesas![0].quantidade;
    await db.transaction(async (tx) => {
      await aplicarOperacao(
        tx as unknown as Tx,
        {
          id: "00000000-0000-4000-8000-00000000aaaa",
          seq: 1,
          setor: "mon",
          ocorridoEm: depois(41_000).toISOString(),
          tipo: "registro",
          dados: {
            registroId: "00000000-0000-4000-8000-00000000bbbb",
            tipoRegistro: "mon_placa",
            quantidade: -1,
            natureza: "ajuste",
            medidaId: 2,
            mesaId: mesas[1],
          },
        },
        { setorId: "mon", tabletId, agora: depois(41_000), ocorridoEm: depois(41_000), desvioMs: null, rejeitados: new Set() },
      );
    });
    expect((await estado(depois(41_000))).mesas![0].quantidade).toBe(antes - 1);
  });
});

describe("fila guardada sem Wi-Fi (CA4)", () => {
  it("grava os 20 pulsos de uma chamada, cada um na hora do próprio aperto, e conta 20 placas", async () => {
    const botao = await novoBotao(2, "B");
    // Do mais antigo para o mais novo, um aperto a cada 31 s, o último há 1 s.
    const corpo = Array.from({ length: 20 }, (_, i) => ({ boot_id: 22, seq: i + 1, atraso_ms: 1_000 + (19 - i) * 31_000 }));
    expect(resultados(await enviar(botao.token, corpo))).toEqual(Array(20).fill("contou"));
    const linhas = await todos<{ seq: number; ocorrido_em: Date }>(
      `select seq, ocorrido_em from pulso_esp32 where botao_id = '${botao.id}' order by id`,
    );
    expect(linhas.map((l) => l.seq)).toEqual(corpo.map((p) => p.seq));
    expect(linhas.map((l) => l.ocorrido_em.getTime())).toEqual(corpo.map((p) => AGORA.getTime() - p.atraso_ms));
    expect(await contar(`registro_producao where botao_id = '${botao.id}'`)).toBe(20);
    expect((await estado()).mesas![1].quantidade).toBe(20);
    // Reenviar o lote inteiro (resposta perdida) não conta de novo.
    expect(resultados(await enviar(botao.token, corpo, depois(3_000)))).toEqual(Array(20).fill("duplicado"));
    expect(await contar(`registro_producao where botao_id = '${botao.id}'`)).toBe(20);
  });

  it("pulso de ontem conta no dia do aperto e devolve as tags do dia para invalidar", async () => {
    const botao = await novoBotao(3, "C");
    const atraso = 24 * 60 * 60_000;
    const saida = await enviar(botao.token, [{ boot_id: 3, seq: 1, atraso_ms: atraso }]);
    expect(resultados(saida)).toEqual(["contou"]);
    expect(saida.invalidar).toEqual(expect.arrayContaining([`dia:mon:${ONTEM}`, "mes:mon:2026-11"]));
    expect(await um(`select dia::text as dia from registro_producao where botao_id = '${botao.id}'`)).toEqual({ dia: ONTEM });
  });

  it("um item fora do formato não trava os outros; lote que não é lista (ou vazio, ou grande demais) é recusado", async () => {
    const botao = await novoBotao(null, "formato");
    const saida = await enviar(botao.token, [
      { boot_id: 1, seq: 1, atraso_ms: -5 },
      { boot_id: 1, seq: 2, atraso_ms: 0 },
      "lixo",
    ]);
    expect(saida.status === 200 && saida.corpo.resultados).toEqual([
      { boot_id: 1, seq: 1, resultado: "invalido" },
      { boot_id: 1, seq: 2, resultado: "mesa_pendente" },
      { boot_id: null, seq: null, resultado: "invalido" },
    ]);
    const cheio = Array.from({ length: 101 }, (_, i) => ({ boot_id: 2, seq: i, atraso_ms: 0 }));
    for (const corpo of [null, {}, { pulsos: [] }, [], cheio]) {
      expect(await enviar(botao.token, corpo)).toMatchObject({ status: 400, corpo: { erro: "dado_invalido" } });
    }
  });
});

describe("trava de 30 s por botão", () => {
  it("conta o primeiro e ignora os seguintes até completar 30 s, na mesma chamada ou em outra", async () => {
    const botao = await novoBotao(4, "limite");
    const saida = await enviar(botao.token, [
      { boot_id: 5, seq: 1, atraso_ms: 60_000 },
      { boot_id: 5, seq: 2, atraso_ms: 59_900, desde_anterior_ms: 100 },
      { boot_id: 5, seq: 3, atraso_ms: 59_000, desde_anterior_ms: 900 },
      { boot_id: 5, seq: 4, atraso_ms: 30_001 },
    ]);
    expect(resultados(saida)).toEqual(["contou", "rapido_demais", "rapido_demais", "rapido_demais"]);
    expect(await um(`select resultado, registro_id from pulso_esp32 where botao_id = '${botao.id}' and seq = 2`)).toEqual({
      resultado: "rapido_demais",
      registro_id: null,
    });
    // 30 s depois do que contou, conta, mesmo logo após um ignorado (os ignorados não renovam a trava).
    const p = { boot_id: 5, seq: 5, atraso_ms: 30_000, desde_anterior_ms: 1 };
    expect(resultados(await enviar(botao.token, [p]))).toEqual(["contou"]);
    expect(resultados(await enviar(botao.token, [{ boot_id: 5, seq: 6, atraso_ms: 10_000 }]))).toEqual(["rapido_demais"]);
    // Reenvio do que já chegou continua sendo duplicado.
    expect(resultados(await enviar(botao.token, [p]))).toEqual(["duplicado"]);
    expect(await contar(`registro_producao where botao_id = '${botao.id}'`)).toBe(2);
  });

  it("100 pulsos no mesmo segundo contam uma vez só", async () => {
    const botao = await novoBotao(null, "rajada");
    const corpo = Array.from({ length: 100 }, (_, i) => ({ boot_id: 9, seq: i + 1, atraso_ms: 1_000 - i * 10 }));
    expect(resultados(await enviar(botao.token, corpo))).toEqual(["mesa_pendente", ...Array(99).fill("rapido_demais")]);
  });

  it("a trava de um botão não interfere no de outra mesa", async () => {
    await pg.exec(`update botao_esp32 set mesa_id = null where mesa_id in ('${mesas[1]}', '${mesas[4]}')`);
    const [a, b] = [await novoBotao(1, "trava 1"), await novoBotao(4, "trava 4")];
    const p = (seq: number) => [{ boot_id: 12, seq, atraso_ms: 0 }];
    expect(resultados(await enviar(a.token, p(1), depois(50_000)))).toEqual(["contou"]);
    expect(resultados(await enviar(b.token, p(1), depois(60_000)))).toEqual(["contou"]);
    expect(resultados(await enviar(a.token, p(2), depois(65_000)))).toEqual(["rapido_demais"]);
    expect(resultados(await enviar(a.token, p(3), depois(80_000)))).toEqual(["contou"]);
    expect(resultados(await enviar(b.token, p(2), depois(80_000)))).toEqual(["rapido_demais"]);
    await pg.exec(`update botao_esp32 set mesa_id = null where id = '${a.id}';
      update botao_esp32 set mesa_id = '${mesas[1]}' where nome = 'Botão de teste A'`);
  });
});

describe("mesa pendente (CA5)", () => {
  it.each([
    [5, "sem medida"],
    [6, "sem operadora"],
  ])("mesa %i (%s): guarda o pulso, não conta placa e atualiza o último pulso da mesa", async (numero) => {
    const botao = await novoBotao(numero, `pendente ${numero}`);
    const [registros, v] = [await contar("registro_producao"), await versao()];
    expect(resultados(await enviar(botao.token, [{ boot_id: 50 + numero, seq: 1, atraso_ms: 2_000 }]))).toEqual([
      "mesa_pendente",
    ]);
    expect(await contar("registro_producao")).toBe(registros);
    expect(await um(`select resultado, registro_id, mesa_id from pulso_esp32 where botao_id = '${botao.id}'`)).toEqual({
      resultado: "mesa_pendente",
      registro_id: null,
      mesa_id: mesas[numero],
    });
    expect(await versao()).toBe(v + 1);
    const mesa = (await estado()).mesas!.find((m) => m.numero === numero)!;
    expect(mesa).toMatchObject({ quantidade: 0, temBotao: true, ultimoEm: new Date(AGORA.getTime() - 2_000).toISOString() });
  });

  it("botão sem mesa também guarda o pulso sem contar", async () => {
    const botao = await novoBotao(null, "sem mesa");
    expect(resultados(await enviar(botao.token, [{ boot_id: 60, seq: 1, atraso_ms: 0 }]))).toEqual(["mesa_pendente"]);
    expect(await um(`select mesa_id from pulso_esp32 where botao_id = '${botao.id}'`)).toEqual({ mesa_id: null });
  });
});

describe("pausa e dia fechado (porta única de escrita)", () => {
  it("o pulso encerra a pausa aberta por contagem e reabre o dia fechado de hoje", async () => {
    const { token, id } = await um<{ id: string }>(
      `select id from botao_esp32 where nome = 'Botão de teste A'`,
    ).then(({ id }) => ({ id, token: gerarTokenDoBotao(id, 1, SEGREDO) }));
    const { id: jornada } = await um<{ id: string }>(`select id from jornada where setor_id = 'mon' and dia = '${DIA}'`);
    const inicio = depois(60_000).toISOString();
    await pg.exec(`
      insert into pausa (id, setor_id, dia, jornada_id, inicio, origem)
      values ('00000000-0000-4000-8000-00000000cccc', 'mon', '${DIA}', '${jornada}', '${inicio}', 'operador');
      update jornada set fechada_em = '${inicio}', fechamento = 'manual' where id = '${jornada}';`);

    expect(resultados(await enviar(token, [{ boot_id: 8, seq: 1, atraso_ms: 0 }], depois(120_000)))).toEqual(["contou"]);
    expect(await um(`select fim, encerrada_por from pausa where id = '00000000-0000-4000-8000-00000000cccc'`)).toEqual({
      fim: depois(120_000),
      encerrada_por: "contagem",
    });
    expect(await um(`select fechada_em from jornada where id = '${jornada}'`)).toEqual({ fechada_em: null });
    expect(await um(`select ator, tablet_id, usuario_id from registro_acao where acao = 'jornada.reaberta'`)).toEqual({
      ator: "botao",
      tablet_id: null,
      usuario_id: null,
    });
    expect(await contar(`registro_producao where botao_id = '${id}'`)).toBeGreaterThan(0);
  });
});

describe("recusas (CA6)", () => {
  let botao: { id: string; token: string };
  beforeAll(async () => {
    botao = await novoBotao(null, "recusas");
    await pg.exec(`update botao_esp32 set mesa_id = null where id = '${botao.id}'`);
  });
  const corpo = [{ boot_id: 90, seq: 1, atraso_ms: 0 }];

  it("sem token, com token adulterado, de outro segredo ou de botão que não existe: 401 e nada gravado", async () => {
    const [pulsos, registros] = [await contar("pulso_esp32"), await contar("registro_producao")];
    const adulterado = botao.token.slice(0, -1) + (botao.token.endsWith("A") ? "B" : "A");
    for (const token of [
      null,
      "",
      "qualquer",
      adulterado,
      botao.token.replace(".1.", ".2."),
      gerarTokenDoBotao(botao.id, 1, "outro-segredo-qualquer-com-32-caracteres"),
      gerarTokenDoBotao("00000000-0000-4000-8000-000000000000", 1, SEGREDO),
    ]) {
      expect(await enviar(token, corpo)).toMatchObject({ status: 401, corpo: { erro: "token_invalido" } });
    }
    expect(await contar("pulso_esp32")).toBe(pulsos);
    expect(await contar("registro_producao")).toBe(registros);
  });

  it("assinatura errada é recusada sem abrir o banco", async () => {
    let aberturas = 0;
    const contado = ((fn) => {
      aberturas += 1;
      return banco(fn);
    }) as Banco;
    for (const token of ["x", `${botao.token}x`]) {
      expect(await receberPulsos(contado, { token, corpo, segredo: SEGREDO })).toMatchObject({ status: 401 });
      expect(await receberHeartbeat(contado, { token, corpo: {}, segredo: SEGREDO })).toMatchObject({ status: 401 });
    }
    expect(aberturas).toBe(0);
  });

  it("sem o segredo no servidor, 503 (sem token continua 401)", async () => {
    expect(await receberPulsos(banco, { token: botao.token, corpo, segredo: null })).toMatchObject({ status: 503 });
    expect(await receberPulsos(banco, { token: null, corpo, segredo: null })).toMatchObject({ status: 401 });
  });

  it("versão de token antiga: 401 e nada gravado", async () => {
    await pg.exec(`update botao_esp32 set token_versao = 2 where id = '${botao.id}'`);
    const pulsos = await contar("pulso_esp32");
    expect(await enviar(botao.token, corpo)).toMatchObject({ status: 401, corpo: { erro: "token_antigo" } });
    expect(await contar("pulso_esp32")).toBe(pulsos);
    expect(await enviar(gerarTokenDoBotao(botao.id, 2, SEGREDO), corpo)).toMatchObject({ status: 200 });
  });

  it("botão desativado: 401 e nada gravado, nem pulso nem produção", async () => {
    const desligado = await novoBotao(null, "desligado");
    await pg.exec(`update botao_esp32 set mesa_id = null, ativo = false where id = '${desligado.id}'`);
    const [pulsos, registros] = [await contar("pulso_esp32"), await contar("registro_producao")];
    expect(await enviar(desligado.token, [{ boot_id: 91, seq: 1, atraso_ms: 0 }])).toMatchObject({
      status: 401,
      corpo: { erro: "botao_desativado" },
    });
    expect(await contar("pulso_esp32")).toBe(pulsos);
    expect(await contar("registro_producao")).toBe(registros);
  });
});

describe("apertos feitos com o botão desativado não contam depois de reativar (SCRUM-89 CA5)", () => {
  /** Desativa ou reativa pela escrita do Admin, com a hora do registro de ações marcada em `em`. */
  async function mudar(botaoId: string, ativo: boolean, em: Date) {
    await banco((tx) => mudarAtivoDoBotaoNoBanco(tx, botaoId, ativo, { usuarioId: admin }, em));
    await pg.exec(`update registro_acao set ocorrido_em = '${em.toISOString()}'
      where entidade_id = '${botaoId}' and acao = '${ativo ? "botao.reativado" : "botao.desativado"}'`);
  }

  it("o que foi apertado antes de desativar conta, mesmo enviado enquanto estava recusado", async () => {
    // A mesa 2 passa para este botão.
    await pg.exec(`update botao_esp32 set mesa_id = null where mesa_id = '${mesas[2]}'`);
    const botao = await novoBotao(2, "intervalo");
    // 40 apertos antes de desativar, um a cada 30 s (o último em −30 s), sem rede.
    const antes = Array.from({ length: 40 }, (_, i) => -1_200_000 + i * 30_000);
    const noIntervalo = [200_000, 290_000];
    const lote = (momentos: number[], desde: number, envio: number) =>
      momentos.map((m, i) => ({ boot_id: 10, seq: desde + i, atraso_ms: envio - m }));
    const registros = await contar("registro_producao");

    await mudar(botao.id, false, depois(150_000));
    for (const envio of [160_000, 220_000]) {
      expect(await enviar(botao.token, lote(antes.slice(0, 25), 1, envio), depois(envio))).toMatchObject({ status: 401 });
    }
    await mudar(botao.id, true, depois(300_000));

    // Reativado: chega tudo, em duas chamadas, e mais um aperto de depois.
    const primeira = await enviar(botao.token, lote(antes.slice(0, 25), 1, 310_000), depois(310_000));
    expect(resultados(primeira)).toEqual(Array(25).fill("contou"));
    const segunda = await enviar(
      botao.token,
      lote([...antes.slice(25), ...noIntervalo, 305_000], 26, 311_000),
      depois(311_000),
    );
    expect(resultados(segunda)).toEqual([...Array(15).fill("contou"), "botao_inativo", "botao_inativo", "contou"]);
    expect(await contar("registro_producao")).toBe(registros + 41);
    expect(await contar(`pulso_esp32 where botao_id = '${botao.id}' and resultado = 'botao_inativo'`)).toBe(2);
  });
});

describe("sinal de vida (CA7)", () => {
  it("atualiza a hora, o firmware e a força do sinal, responde a mesa e não cria pulso", async () => {
    const botao = await novoBotao(null, "vida");
    const pulsos = await contar("pulso_esp32");
    const saida = await receberHeartbeat(banco, {
      token: botao.token,
      corpo: { firmware: "1.0.0", rssi: -61 },
      segredo: SEGREDO,
      agora: AGORA,
    });
    expect(saida).toMatchObject({
      status: 200,
      corpo: { ok: true, botao: { nome: "Botão de teste vida", mesa: null, mesaPronta: false } },
    });
    expect(
      await um(`select ultimo_heartbeat_em, firmware, rssi, ultimo_pulso_em from botao_esp32 where id = '${botao.id}'`),
    ).toEqual({ ultimo_heartbeat_em: AGORA, firmware: "1.0.0", rssi: -61, ultimo_pulso_em: null });
    expect(await contar("pulso_esp32")).toBe(pulsos);
    // Corpo vazio só renova a hora.
    await receberHeartbeat(banco, { token: botao.token, corpo: {}, segredo: SEGREDO, agora: depois(30_000) });
    expect(await um(`select ultimo_heartbeat_em, firmware, rssi from botao_esp32 where id = '${botao.id}'`)).toEqual({
      ultimo_heartbeat_em: depois(30_000),
      firmware: "1.0.0",
      rssi: -61,
    });
  });

  it("recusa token inválido, desativado e corpo fora do formato", async () => {
    const botao = await novoBotao(null, "vida 2");
    const chamar = (token: string | null, corpo: unknown) => receberHeartbeat(banco, { token, corpo, segredo: SEGREDO });
    expect(await chamar(null, {})).toMatchObject({ status: 401 });
    expect(await chamar(botao.token, { rssi: 12 })).toMatchObject({ status: 400 });
    expect(await chamar(botao.token, null)).toMatchObject({ status: 400 });
    await pg.exec(`update botao_esp32 set ativo = false where id = '${botao.id}'`);
    expect(await chamar(botao.token, {})).toMatchObject({ status: 401, corpo: { erro: "botao_desativado" } });
    expect(await um(`select ultimo_heartbeat_em from botao_esp32 where id = '${botao.id}'`)).toEqual({
      ultimo_heartbeat_em: null,
    });
  });
});
