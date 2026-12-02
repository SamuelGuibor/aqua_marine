// RH · Pausas contra o banco das migrations, num PGlite em memória (SCRUM-77 CA1, CA2, CA6). Nada cai no Neon.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { aplicarMigrations, novoBancoDeTeste } from "../db/pglite-teste";
import { gravarPausasDeTeste } from "../db/pausas-teste";
import { type Escrita, semearBanco } from "../db/semear";
import { temposDoDia } from "../dominio/pausas";
import { minutosDaPausa, resumoPausas } from "../dominio/pausas-resumo";
import { AGORA_PAUSAS, DIA_PAUSAS, PAUSAS_DE_HOJE, PAUSAS_DE_ONTEM, PAUSAS_DO_MES } from "../exemplos/rh-pausas-dados";
import type { Leitor } from "./agora";
import { diaAnterior, diasEntre, intervaloDaTela, lerPausasDoRH } from "./pausas-rh";

const { pg, db } = novoBancoDeTeste();
const leitor = db as unknown as Leitor;
const AGORA = new Date(AGORA_PAUSAS);

beforeAll(async () => {
  await aplicarMigrations(pg);
  await semearBanco(db as unknown as Escrita, { senhaAdmin: "senha-de-teste-local", agora: AGORA });
  await gravarPausasDeTeste(pg, [...PAUSAS_DO_MES, ...PAUSAS_DE_ONTEM, ...PAUSAS_DE_HOJE]);
  await pg.exec(`insert into aviso_dispensado (id, setor_id, aviso_em, dispensado_em)
    values ('00000000-0000-4000-9300-000000000001', 'mon', '2026-11-09T13:00:00Z', '2026-11-09T13:01:00Z')`);
});

afterAll(async () => {
  await pg.close();
});

describe("datas", () => {
  it("ontem, intervalo e dias", () => {
    expect(diaAnterior("2026-12-01")).toBe("2026-11-30");
    expect(intervaloDaTela("2026-12-01")).toEqual({ ontem: "2026-11-30", inicioMes: "2026-12-01", de: "2026-11-30" });
    expect(intervaloDaTela(DIA_PAUSAS).de).toBe("2026-11-01");
    expect(diasEntre("2026-11-29", "2026-12-02")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
  });
});

describe("lerPausasDoRH", () => {
  it("lê o mês, ontem e hoje, o catálogo, as regras e o primeiro dia do mês", async () => {
    const d = await lerPausasDoRH(AGORA, leitor);
    expect(d.dia).toBe(DIA_PAUSAS);
    expect(d.ontem).toBe("2026-11-09");
    expect(d.primeiroDiaDoMes).toBe("2026-11-03");
    expect(d.pausas).toHaveLength(PAUSAS_DO_MES.length + PAUSAS_DE_ONTEM.length + PAUSAS_DE_HOJE.length);
    expect(d.dispensas).toEqual([{ setorId: "mon", dia: "2026-11-09" }]);
    expect(d.config.minutos).toEqual({ inj: 15, mon: 15, tes: 15 });
    expect(d.config.inicioJornada.inj).toBe("07:00");
    expect(d.config.categorias.map((c) => c.id)).toEqual([
      "manutencao",
      "falta_material",
      "troca_medida",
      "refeicao",
      "energia_ar_agua",
      "pessoas",
      "outro",
    ]);
    const molde = d.pausas.find((p) => p.motivoTexto === "Molde" && p.dia === DIA_PAUSAS);
    expect(molde).toMatchObject({ setorId: "inj", origem: "aviso_respondido", descricao: "Molde de 3 m vazando água na saída" });
    expect(molde?.motivoId).toBeTruthy();
    expect(d.resumo.setores).toHaveLength(3);
  });

  it("hoje · todos: 1h26 em 5 paradas + 2 refeições, 4 avisos, 1 sem resposta, Manutenção 43 min (77 CA1, CA2)", async () => {
    const d = await lerPausasDoRH(AGORA, leitor);
    const hoje = d.pausas.filter((p) => p.dia === DIA_PAUSAS);
    const r = resumoPausas(hoje, { agora: AGORA, ordem: d.config.categorias.map((c) => c.id) });
    expect(r).toMatchObject({ tempoParadoMin: 86, paradas: 5, refeicoes: 2, avisos: 4, semResposta: 1 });
    expect(r.maiorCausa).toEqual({ categoriaId: "manutencao", minutos: 43, pctDoParado: 50 });
  });

  it("o parado do mês é o mesmo de temposDoDia por setor e dia, a base do Desempenho (77 CA6)", async () => {
    const d = await lerPausasDoRH(AGORA, leitor);
    const mes = d.pausas.filter((p) => p.dia >= d.inicioMes);
    const r = resumoPausas(mes, { agora: AGORA });
    let parado = 0;
    for (const chave of new Set(mes.map((p) => `${p.setorId}|${p.dia}`))) {
      const [setorId, dia] = chave.split("|");
      const doDia = mes.filter((p) => p.setorId === setorId && p.dia === dia);
      const inicio = new Date(`${dia}T00:00:00-03:00`);
      const fim = new Date(Math.min(AGORA.getTime(), inicio.getTime() + 86_400_000));
      parado += temposDoDia(
        inicio,
        fim,
        doDia.map((p) => ({ inicio: new Date(p.inicio), fim: p.fim ? new Date(p.fim) : null, planejada: p.planejada })),
      ).paradoMin;
    }
    expect(r.tempoParadoMin).toBe(parado);
    expect(r.tempoParadoMin).toBe(mes.filter((p) => !p.planejada).reduce((s, p) => s + minutosDaPausa(p, AGORA), 0));
  });
});
