// resumoAgora e estadoDoSetor contra o banco das migrations, num PGlite em memória (SCRUM-39 CA2, CA3).
// Registros de produção fictícios; nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { TIPOS_QUE_CONTAM } from "../dominio/producao";
import type { SetorId } from "../dominio/tablets";
import { type Leitor, type ResumoAgora, resumoAgora, resumoAgoraSeMudou } from "./agora";
import { type EstadoDoSetor, estadoDoSetor, estadoDoSetorSeMudou, lerConfigDoSetor } from "./setor";

const { pg, db } = novoBancoDeTeste();
const leitor = db as unknown as Leitor;
const opcoes = (agora: Date) => ({
  agora,
  db: leitor,
  config: (s: SetorId, d: string) => lerConfigDoSetor(s, d, leitor),
});

const DIA = "2026-11-27";
const ONTEM = "2026-11-26";
const AGORA = new Date("2026-11-27T18:36:00Z"); // 15:36 em São Paulo
const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];

let admin: string;
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const jornadas: Record<string, string> = {};

async function registro(r: {
  setor: SetorId;
  tipo: string;
  quantidade: number;
  placas: number;
  em: string;
  dia?: string;
  lote?: string | null;
  mesa?: string | null;
  operadora?: string | null;
  medida?: number;
}) {
  const dia = r.dia ?? DIA;
  const id = uuid();
  const nulo = (v: string | null | undefined) => (v ? `'${v}'` : "null");
  await pg.exec(`
    insert into registro_producao
      (id, setor_id, dia, jornada_id, lote_id, tipo, natureza, quantidade, placas, ciclos,
       medida_id, mesa_id, operadora_id, origem, usuario_id, ocorrido_em)
    values ('${id}', '${r.setor}', '${dia}', '${jornadas[`${r.setor}:${dia}`]}', ${nulo(r.lote)},
      '${r.tipo}', 'toque', ${r.quantidade}, ${r.placas}, 0, ${r.medida ?? 2},
      ${nulo(r.mesa)}, ${nulo(r.operadora)}, 'rh', '${admin}', '${r.em}')`);
  return id;
}

async function somaDaView(setor: SetorId, dia = DIA) {
  const tipos = TIPOS_QUE_CONTAM[setor].map((t) => `'${t}'`).join(",");
  return (
    await um<{ n: number }>(`
      select coalesce(sum(placas), 0)::int as n from v_producao_dia
      where setor_id = '${setor}' and dia = '${dia}' and tipo in (${tipos})`)
  ).n;
}

let loteInj: string;
let mesa1: string;
let ana: string;

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, {
    senhaAdmin: "senha-de-teste-local",
    agora: AGORA,
  });
  ({ id: admin } = await um<{ id: string }>("select id from usuario where papel = 'admin'"));

  for (const setor of ["inj", "mon", "tes"]) {
    for (const dia of [ONTEM, DIA]) {
      const { id } = await um<{ id: string }>(`
        insert into jornada (setor_id, dia, aberta_em, origem)
        values ('${setor}', '${dia}', '${dia}T10:22:00Z', 'rh') returning id`);
      jornadas[`${setor}:${dia}`] = id;
    }
  }
  loteInj = uuid();
  await pg.exec(`
    insert into lote (id, setor_id, jornada_id, dia, medida_id, sequencia, aberto_em)
    values ('${loteInj}', 'inj', '${jornadas[`inj:${DIA}`]}', '${DIA}', 2, 1, '${DIA}T10:22:00Z')`);
  ({ id: ana } = await um<{ id: string }>(
    "insert into operadora (nome) values ('TESTE Ana') returning id",
  ));
  ({ id: mesa1 } = await um<{ id: string }>("select id::text as id from mesa where numero = 1"));
  await pg.exec(`update mesa set operadora_id = '${ana}', medida_id = 2 where id = '${mesa1}'`);

  // Ontem: um número grande que nunca pode aparecer hoje.
  await registro({ setor: "inj", tipo: "inj_boa2", quantidade: 400, placas: 800, em: `${ONTEM}T15:00:00Z`, dia: ONTEM });
  // Hoje, Injetora: 230 + 10 boas (240), 3 perdas que não contam.
  await registro({ setor: "inj", tipo: "inj_boa2", quantidade: 115, placas: 230, em: `${DIA}T10:22:00Z`, lote: loteInj });
  await registro({ setor: "inj", tipo: "inj_boa1", quantidade: 10, placas: 10, em: `${DIA}T17:00:00Z`, lote: loteInj });
  await registro({ setor: "inj", tipo: "inj_perda_cab_meio", quantidade: 3, placas: 3, em: `${DIA}T17:10:00Z`, lote: loteInj });
  // Montagem: 5 da Ana na mesa 1, 3 sem operadora na mesa 1, −1 da Ana.
  await registro({ setor: "mon", tipo: "mon_placa", quantidade: 5, placas: 5, em: `${DIA}T11:00:00Z`, mesa: mesa1, operadora: ana });
  await registro({ setor: "mon", tipo: "mon_placa", quantidade: 3, placas: 3, em: `${DIA}T11:30:00Z`, mesa: mesa1 });
  await registro({ setor: "mon", tipo: "mon_placa", quantidade: -1, placas: -1, em: `${DIA}T12:00:00Z`, mesa: mesa1, operadora: ana });
  // Teste & Embalagem: 2 pacotes de 10 e 1 defeito.
  await registro({ setor: "tes", tipo: "tes_pacote", quantidade: 2, placas: 20, em: `${DIA}T13:00:00Z`, medida: 3 });
  await registro({ setor: "tes", tipo: "tes_defeito_caninho", quantidade: 1, placas: 1, em: `${DIA}T13:05:00Z`, medida: 3 });
  // A Montagem fechou o dia.
  await pg.exec(`update jornada set fechada_em = '${DIA}T19:00:00Z', fechamento = 'rh'
    where id = '${jornadas[`mon:${DIA}`]}'`);
  await pg.exec("update setor_estado set versao = 12 where setor_id = 'inj'");
  await pg.exec("update setor_estado set versao = 4 where setor_id = 'mon'");
  await pg.exec("update setor_estado set versao = 9 where setor_id = 'tes'");
}, 60_000);

afterAll(() => pg.close());

describe("resumoAgora no banco", () => {
  it("valor de cada setor = soma de placas que contam em v_producao_dia (CA3), sem o dia anterior", async () => {
    const r = await resumoAgora(AGORA, leitor);
    expect(r.dia).toBe(DIA);
    expect(r.setores.map((s) => s.setorId)).toEqual(["inj", "mon", "tes"]);
    expect(r.setores.map((s) => s.nome)).toEqual(["Injetora", "Montagem", "Teste & Embalagem"]);
    expect(r.setores.map((s) => s.valor)).toEqual([240, 7, 20]);
    for (const s of r.setores) expect(s.valor).toBe(await somaDaView(s.setorId));
    expect(r.setores[0]).toMatchObject({
      pct: 89,
      faltam: 30,
      ritmo: 29,
      previsao: "16:38",
      situacao: "rodando",
      versao: 12,
      primeiroEm: "2026-11-27T10:22:00.000Z",
      ultimoEm: "2026-11-27T17:10:00.000Z",
    });
    expect(r.setores[1].situacao).toBe("fechado");
    expect(r.setores[2].porMedida).toEqual([{ medidaId: 3, comprimentoM: 4, placas: 20 }]);
    expect(r.versao).toBe("2026-11-27:12.4.9");
  });

  it("com ?v= igual responde { mudou: false }; depois de um toque, valor e versão maiores (CA2)", async () => {
    const antes = (await resumoAgora(AGORA, leitor)) as ResumoAgora;
    expect(await resumoAgoraSeMudou(antes.versao, AGORA, leitor)).toEqual({ mudou: false });

    // O que o SCRUM-38 faz numa transação: grava o toque e sobe a versão do setor.
    await registro({ setor: "tes", tipo: "tes_pacote", quantidade: 1, placas: 10, em: `${DIA}T18:00:00Z`, medida: 3 });
    await pg.exec("update setor_estado set versao = versao + 1 where setor_id = 'tes'");

    const depois = await resumoAgoraSeMudou(antes.versao, AGORA, leitor);
    expect("mudou" in depois).toBe(false);
    const r = depois as ResumoAgora;
    expect(r.setores[2].valor).toBe(antes.setores[2].valor + 10);
    expect(r.setores[2].versao).toBeGreaterThan(antes.setores[2].versao);
    expect(r.versao).toBe("2026-11-27:12.4.10");
    expect(await resumoAgoraSeMudou(r.versao, AGORA, leitor)).toEqual({ mudou: false });
  });

  it("na virada do dia a mesma versão não segura o número de ontem", async () => {
    const hoje = await resumoAgora(AGORA, leitor);
    const amanha = new Date("2026-11-28T12:00:00Z");
    const r = await resumoAgoraSeMudou(hoje.versao, amanha, leitor);
    expect("mudou" in r).toBe(false);
    const resumo = r as ResumoAgora;
    expect(resumo.setores.map((s) => [s.valor, s.situacao])).toEqual([
      [0, "sem_producao"],
      [0, "sem_producao"],
      [0, "sem_producao"],
    ]);
  });
});

describe("estadoDoSetor no banco", () => {
  it("Injetora: total = resumo = view (CA3), lote aberto com totais, últimos registros de hoje", async () => {
    const e = await estadoDoSetor("inj", opcoes(AGORA));
    const resumo = await resumoAgora(AGORA, leitor);
    expect(e.totais.valor).toBe(240);
    expect(e.totais.valor).toBe(resumo.setores[0].valor);
    expect(e.totais.valor).toBe(await somaDaView("inj"));
    expect(e).toMatchObject({ setorId: "inj", nome: "Injetora", dia: DIA, versao: "2026-11-27:12", situacao: "rodando" });
    expect(e.config).toMatchObject({ meta: 270, minutosAvisoParada: 10 });
    expect(e.config.medidas.map((m) => m.comprimentoM)).toEqual([2, 3, 4, 5]);
    expect(e.jornada).toMatchObject({ fechadaEm: null, abertaEm: "2026-11-27T10:22:00.000Z" });
    expect(e.lote?.id).toBe(loteInj);
    expect(e.lote?.totais).toEqual(
      expect.arrayContaining([
        { tipo: "inj_boa2", quantidade: 115, placas: 230, ciclos: 0 },
        { tipo: "inj_boa1", quantidade: 10, placas: 10, ciclos: 0 },
        { tipo: "inj_perda_cab_meio", quantidade: 3, placas: 3, ciclos: 0 },
      ]),
    );
    expect(e.ultimosRegistros.map((r) => r.tipo)).toEqual(["inj_perda_cab_meio", "inj_boa1", "inj_boa2"]);
    expect(e.mesas).toBeNull();
  });

  it("Montagem: mesas com operadora, medida e quantidade; sem lote", async () => {
    const e = await estadoDoSetor("mon", opcoes(AGORA));
    expect(e.totais.valor).toBe(await somaDaView("mon"));
    expect(e.situacao).toBe("fechado");
    expect(e.lote).toBeNull();
    expect(e.mesas).toHaveLength(6);
    expect(e.mesas?.[0]).toMatchObject({
      numero: 1,
      operadoraId: ana,
      operadoraNome: "TESTE Ana",
      medidaId: 2,
      quantidade: 7,
      quantidadeOperadora: 4,
    });
    expect(e.mesas?.[1]).toMatchObject({ numero: 2, operadoraId: null, quantidade: 0, quantidadeOperadora: 0 });
  });

  it("com ?v= igual responde { mudou: false }", async () => {
    const e = (await estadoDoSetor("tes", opcoes(AGORA))) as EstadoDoSetor;
    expect(e.totais.valor).toBe(await somaDaView("tes"));
    expect(e.config.placasPorPacote).toEqual({ padrao: 10, min: 1, max: 30 });
    expect(await estadoDoSetorSeMudou("tes", e.versao, opcoes(AGORA))).toEqual({ mudou: false });
    expect("mudou" in (await estadoDoSetorSeMudou("tes", "2026-11-27:0", opcoes(AGORA)))).toBe(false);
  });
});
