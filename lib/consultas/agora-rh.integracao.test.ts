// RH · Agora contra o banco das migrations, num PGlite em memória (SCRUM-67 CA1 a CA4, SCRUM-68 CA1, CA2, CA7).
// Grava o dia do protótipo (terça 10/11, 09:49:57) e confere os números que a tela mostra. Nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { etapasDoAgora, legendaDaMeta, numerosDeHoje } from "@/components/rh/agora/contas";
import { paineisDoAgora } from "@/components/rh/agora/paineis";

import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import type { SetorId } from "../dominio/tablets";
import { type Leitor, resumoAgora } from "./agora";
import { type AgoraRH, agoraDoRH, agoraDoRHSeMudou } from "./agora-rh";

const { pg, db } = novoBancoDeTeste();
const leitor = db as unknown as Leitor;

const DIA = "2026-11-10";
const AGORA = new Date("2026-11-10T12:49:57Z"); // 09:49:57 em São Paulo
const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];

let admin: string;
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const jornadas: Partial<Record<SetorId, string>> = {};
const lotes: Partial<Record<SetorId, string>> = {};
const operadoras: Record<string, string> = {};
const mesas: Record<number, string> = {};

async function registro(r: {
  setor: SetorId;
  tipo: string;
  quantidade: number;
  placas: number;
  ciclos?: number;
  em: string;
  medida?: number;
  mesa?: number;
  operadora?: string;
}) {
  const nulo = (v: string | undefined) => (v ? `'${v}'` : "null");
  await pg.exec(`
    insert into registro_producao
      (id, setor_id, dia, jornada_id, lote_id, tipo, natureza, quantidade, placas, ciclos,
       medida_id, mesa_id, operadora_id, origem, usuario_id, ocorrido_em)
    values ('${uuid()}', '${r.setor}', '${DIA}', '${jornadas[r.setor]}', ${nulo(lotes[r.setor])},
      '${r.tipo}', 'toque', ${r.quantidade}, ${r.placas}, ${r.ciclos ?? 0}, ${r.medida ?? 2},
      ${nulo(r.mesa ? mesas[r.mesa] : undefined)}, ${nulo(r.operadora ? operadoras[r.operadora] : undefined)},
      'rh', '${admin}', '${r.em}')`);
}

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: AGORA });
  ({ id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'"));

  for (const setor of ["inj", "mon", "tes"] as const) {
    ({ id: jornadas[setor] } = await um<{ id: string }>(`
      insert into jornada (setor_id, dia, aberta_em, origem)
      values ('${setor}', '${DIA}', '${DIA}T10:00:00Z', 'rh') returning id`));
  }
  for (const setor of ["inj", "tes"] as const) {
    lotes[setor] = uuid();
    await pg.exec(`
      insert into lote (id, setor_id, jornada_id, dia, medida_id, sequencia, aberto_em)
      values ('${lotes[setor]}', '${setor}', '${jornadas[setor]}', '${DIA}', 2, 1, '${DIA}T10:16:00Z')`);
  }
  for (const nome of ["Helena", "Maiara", "Maria", "Daniel"]) {
    ({ id: operadoras[nome] } = await um<{ id: string }>(`insert into operadora (nome) values ('${nome}') returning id`));
  }
  for (const numero of [1, 2, 3, 4, 5, 6]) {
    ({ id: mesas[numero] } = await um<{ id: string }>(`select id::text as id from mesa where numero = ${numero}`));
  }
  const mesa = (numero: number, nome: string, medidaId: number) =>
    pg.exec(`update mesa set operadora_id = '${operadoras[nome]}', medida_id = ${medidaId} where id = '${mesas[numero]}'`);
  await mesa(1, "Helena", 1);
  await mesa(2, "Helena", 2);
  await mesa(3, "Maiara", 2);
  await mesa(4, "Maria", 2);

  // Injetora 3 m: 76 boas de 2 ciclos e 3 perdas.
  await registro({ setor: "inj", tipo: "inj_boa2", quantidade: 76, placas: 76, ciclos: 152, em: `${DIA}T10:16:30Z` });
  await registro({ setor: "inj", tipo: "inj_perda_cab_meio", quantidade: 2, placas: 2, ciclos: 2, em: `${DIA}T11:00:00Z` });
  await registro({ setor: "inj", tipo: "inj_perda_can_total", quantidade: 1, placas: 1, ciclos: 1, em: `${DIA}T12:49:40Z` });
  // Montagem.
  await registro({ setor: "mon", tipo: "mon_placa", quantidade: 44, placas: 44, em: `${DIA}T12:41:02Z`, medida: 1, mesa: 1, operadora: "Helena" });
  await registro({ setor: "mon", tipo: "mon_placa", quantidade: 21, placas: 21, em: `${DIA}T12:47:30Z`, mesa: 2, operadora: "Helena" });
  await registro({ setor: "mon", tipo: "mon_placa", quantidade: 54, placas: 54, em: `${DIA}T12:49:12Z`, mesa: 3, operadora: "Maiara" });
  await registro({ setor: "mon", tipo: "mon_placa", quantidade: 39, placas: 39, em: `${DIA}T12:48:40Z`, mesa: 4, operadora: "Maria" });
  await registro({ setor: "mon", tipo: "mon_placa", quantidade: 3, placas: 3, em: `${DIA}T11:20:00Z`, operadora: "Daniel" });
  // Teste & Embalagem 3 m: 12 pacotes de 10, 7 caninho, 12 cabeçote; pausado no café desde 09:45:30.
  await registro({ setor: "tes", tipo: "tes_pacote", quantidade: 12, placas: 120, em: `${DIA}T12:45:41Z` });
  await registro({ setor: "tes", tipo: "tes_defeito_caninho", quantidade: 7, placas: 7, em: `${DIA}T12:30:00Z` });
  await registro({ setor: "tes", tipo: "tes_defeito_cabecote", quantidade: 12, placas: 12, em: `${DIA}T12:35:00Z` });
  await pg.exec(`
    insert into pausa (id, setor_id, dia, jornada_id, inicio, origem, categoria_id, motivo_texto, planejada)
    values ('${uuid()}', 'tes', '${DIA}', '${jornadas.tes}', '${DIA}T12:45:30Z', 'operador', 'refeicao', 'café', true)`);
  // Estoque 3 m: 384 pacotes.
  await pg.exec(`
    insert into estoque_movimento (tipo, medida_id, pacotes, placas, motivo, usuario_id, ocorrido_em)
    values ('saldo_inicial', 2, 384, 3840, 'TESTE saldo', '${admin}', '${DIA}T09:00:00Z')`);
}, 60_000);

afterAll(() => pg.close());

const agoraMs = AGORA.getTime();

describe("RH · Agora no banco", () => {
  let dados: AgoraRH;
  beforeAll(async () => {
    dados = await agoraDoRH(AGORA, leitor);
  });

  it("as etapas e os números do protótipo (SCRUM-67 CA1)", () => {
    const [inj, mon, tes] = etapasDoAgora(dados, null, agoraMs);
    expect([inj, mon, tes].map((e) => [e.valor, e.meta, e.pct])).toEqual([
      [76, 270, 28],
      [161, 270, 60],
      [120, 270, 44],
    ]);
    expect(tes.teste).toMatchObject({ testadas: 139, aprovacao: "86,3%" });
    expect(numerosDeHoje(dados, null).map((x) => x.valor)).toEqual(["513,5", "96,2%", "86,3%", "384"]);
    expect(legendaDaMeta(dados)).toBe("% da meta · 270 por dia");
  });

  it("os mesmos números do resumo da Fábrica e da tela do setor (SCRUM-67 CA2)", async () => {
    const fabrica = await resumoAgora(AGORA, leitor);
    expect(dados.setores).toEqual(fabrica.setores);
    expect(dados.versao).toBe(`${fabrica.versao}~m270.270.270`);
  });

  it("estados: pausado com os minutos, rodando, parado sem motivo depois do aviso (SCRUM-67 CA4)", () => {
    expect(etapasDoAgora(dados, null, agoraMs).map((e) => e.estado.texto)).toEqual([
      "Rodando",
      "Rodando",
      "Pausado · café · 4 min",
    ]);
  });

  it("parado sem motivo passado o aviso e sem produção no dia seguinte (SCRUM-67 CA4)", async () => {
    const depois = new Date("2026-11-10T13:10:00Z");
    const tarde = await agoraDoRH(depois, leitor);
    const [inj, mon] = etapasDoAgora(tarde, null, depois.getTime());
    expect(inj.estado.texto).toBe("Parado há 20 min · sem motivo");
    expect(mon.estado.texto).toBe("Parado há 20 min · sem motivo");

    const amanha = new Date("2026-11-11T12:00:00Z");
    const vazio = await agoraDoRH(amanha, leitor);
    // A pausa do Teste ficou aberta de ontem (o fechamento do dia é do cron): só Injetora e Montagem servem aqui.
    expect(etapasDoAgora(vazio, null, amanha.getTime()).map((e) => [e.valor, e.estado.texto]).slice(0, 2)).toEqual([
      [0, "Sem produção hoje"],
      [0, "Sem produção hoje"],
    ]);
    expect(vazio.setores[2].valor).toBe(0);
    const p = paineisDoAgora(vazio, null);
    expect([p.inj.vazio, p.mon.vazio, p.tes.vazio]).toEqual(["Sem produção hoje", "Sem produção hoje", "Sem produção hoje"]);
  });

  it("os painéis com mesas, operadoras e 'sem mesa' (SCRUM-68 CA1, CA2)", () => {
    const p = paineisDoAgora(dados, null);
    expect(p.inj.etiqueta).toBe("lote 3 m · 1,5 m²");
    expect(p.inj.placas.map((x) => x.valor)).toEqual([76, 3, 0]);
    expect(p.mon.operadoras.map((o) => [o.nome, o.total, o.semMesa])).toEqual([
      ["Helena", 65, false],
      ["Maiara", 54, false],
      ["Maria", 39, false],
      ["Daniel", 3, true],
    ]);
    expect(p.mon.mesas.map((m) => [m.rotulo, m.ocupada, m.quantidade])).toEqual([
      ["Mesa 1", true, 44],
      ["Mesa 2", true, 21],
      ["Mesa 3", true, 54],
      ["Mesa 4", true, 39],
      ["Mesa 5", false, 0],
      ["Mesa 6", false, 0],
    ]);
    expect(p.tes.ladrilhos.map((l) => l.valor)).toEqual(["19", "13,7%", "120", "12"]);
  });
});

describe("Atualização (SCRUM-67 CA2, CA3; SCRUM-68 CA7)", () => {
  it("com ?v= igual responde { mudou: false }; uma placa nova na mesa muda mesa, operadora e 'última'", async () => {
    const antes = await agoraDoRH(AGORA, leitor);
    expect(await agoraDoRHSeMudou(antes.versao, AGORA, leitor)).toEqual({ mudou: false });

    await registro({ setor: "mon", tipo: "mon_placa", quantidade: 1, placas: 1, em: `${DIA}T12:49:55Z`, mesa: 3, operadora: "Maiara" });
    await pg.exec("update setor_estado set versao = versao + 1 where setor_id = 'mon'");
    const depois = (await agoraDoRHSeMudou(antes.versao, AGORA, leitor)) as AgoraRH;
    expect("mudou" in depois).toBe(false);
    expect(depois.setores[1].valor).toBe(162);
    const p = paineisDoAgora(depois, null);
    expect(p.mon.operadoras.find((o) => o.nome === "Maiara")?.total).toBe(55);
    expect(p.mon.mesas[2].quantidade).toBe(55);
    expect(p.mon.ultimoEm).toBe("2026-11-10T12:49:55.000Z");
  });

  it("meta nova (vigência do RH) sem subir setor_estado.versao muda anel e legenda na próxima consulta", async () => {
    const antes = await agoraDoRH(AGORA, leitor);
    await pg.exec(`insert into meta_setor (setor_id, placas_dia, vigente_de) values ('inj', 300, '${DIA}')`);
    const depois = (await agoraDoRHSeMudou(antes.versao, AGORA, leitor)) as AgoraRH;
    expect("mudou" in depois).toBe(false);
    expect(depois.versao).toMatch(/~m300\.270\.270$/);
    const [inj] = etapasDoAgora(depois, null, agoraMs);
    expect([inj.meta, inj.pct]).toEqual([300, 25]);
    expect(legendaDaMeta(depois)).toBe("% da meta do dia");
    expect(await agoraDoRHSeMudou(depois.versao, AGORA, leitor)).toEqual({ mudou: false });
  });
});
