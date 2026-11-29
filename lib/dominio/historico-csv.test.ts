// CSV do histórico (SCRUM-62 CA7) e a rota GET /api/historico/[setor]/csv (CA6), com os dias de exemplo.
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  AGORA_INJ_TES,
  AGORA_MON,
  dadosDoExemplo,
  DIAS_INJETORA,
  DIAS_MONTAGEM,
  DIAS_TESTE,
  janelaDe,
} from "../exemplos/historico-dados";
import { montarHistorico } from "./historico";
import { cabecalhoDoCsv, celula, gerarCsv, linhasDoCsv } from "./historico-csv";

const inj = (medida: number | null = null) =>
  montarHistorico(dadosDoExemplo("inj", DIAS_INJETORA, janelaDe(-6, "2026-11-09", AGORA_INJ_TES)), medida);
const mon = () => montarHistorico(dadosDoExemplo("mon", DIAS_MONTAGEM, janelaDe(-6, "2026-11-10", AGORA_MON)));
const tes = () => montarHistorico(dadosDoExemplo("tes", DIAS_TESTE, janelaDe(-6, "2026-11-09", AGORA_INJ_TES)));

describe("CSV do histórico (CA7)", () => {
  it("BOM, separador ;, vírgula decimal, um cabeçalho e uma linha por dia × medida", () => {
    const csv = gerarCsv(inj())!;
    expect(csv.startsWith("﻿")).toBe(true);
    const linhas = csv.slice(1).trimEnd().split("\r\n");
    expect(linhas[0]).toBe(cabecalhoDoCsv("inj").join(";"));
    // 09/11 tem 2 medidas, 04/11 tem 2, os outros 3 dias têm 1.
    expect(linhas).toHaveLength(1 + 7);
    expect(linhas[1]).toBe(
      "09/11/2026;segunda;não;07:09;17:51;634;7;270;276;Tablet Injetora;não;não;2;28;3;3;62;90,3;28",
    );
    expect(linhas[2].split(";").slice(13)).toEqual(["248", "3", "3", "502", "98,8", "372"]);
  });

  it("com medida, só as linhas daquela medida", () => {
    const linhas = linhasDoCsv(inj(4));
    expect(linhas).toHaveLength(1);
    expect(linhas[0][12]).toBe(4);
  });

  it("Montagem: dia × medida × operadora × mesa; lançamento sem operadora e dia zerado numa linha", () => {
    const linhas = linhasDoCsv(mon());
    expect(cabecalhoDoCsv("mon")).toEqual(expect.arrayContaining(["Operadora", "Mesa"]));
    const op = (l: (typeof linhas)[number]) => [l[0], l[12], l[13], l[14], l[15]];
    expect(linhas.map(op)).toEqual([
      ["10/11/2026", 2, "Helena", 1, 31],
      ["10/11/2026", 3, "Helena", 2, 21],
      ["10/11/2026", 3, "Maiara", 3, 44],
      ["10/11/2026", 3, "Maria", 4, 31],
      ["06/11/2026", null, null, null, null],
      ["05/11/2026", 3, null, null, 342],
    ]);
    expect(linhas[4][11]).toBe(true);
  });

  it("Teste: embaladas, pacotes, defeitos e % de perda por medida", () => {
    const [primeira] = linhasDoCsv(tes());
    expect(primeira.slice(12)).toEqual([2, 60, 60, 6, 0, 0, 0, 60, 45]);
    expect(gerarCsv(tes())!.split("\r\n")[2].split(";").slice(13, 19)).toEqual(["223", "150", "15", "41", "32", "32,7"]);
  });

  it("período sem dia = sem arquivo; texto com ; ou aspas vai entre aspas", () => {
    expect(gerarCsv(inj(5))).toBeNull();
    expect(celula('Tablet "A"; 2')).toBe('"Tablet ""A""; 2"');
    expect(celula(2032.5)).toBe("2032,5");
    expect(celula(null)).toBe("");
  });
});

// ---------------------------------------------------------------------------
// A rota (CA6), com o acesso, a consulta e o banco trocados por dublês
// ---------------------------------------------------------------------------

const acesso = vi.hoisted(() => ({
  tablet: null as null | { tabletId: string; setorId: string | null },
  sessao: null as null | { usuarioId: string },
  gravados: [] as unknown[],
}));

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/auth/acesso", () => {
  class AcessoNegado extends Error {
    motivo = "sem_tablet";
  }
  return {
    AcessoNegado,
    exigirTablet: async () => {
      if (!acesso.tablet) throw new AcessoNegado();
      return acesso.tablet;
    },
    lerSessao: async () => acesso.sessao,
  };
});
vi.mock("@/lib/consultas/historico", () => ({
  historicoDoPeriodo: async (_s: string, _p: string, medida: number | null) => inj(medida),
}));
vi.mock("@/lib/db/cliente", () => ({
  transacao: async (fn: (tx: unknown) => Promise<unknown>) =>
    fn({ insert: () => ({ values: async (v: unknown) => acesso.gravados.push(v) }) }),
}));

const { GET } = await import("../../app/api/historico/[setor]/csv/route");
const pedir = (setor: string, busca: string) =>
  GET(new Request(`http://localhost/api/historico/${setor}/csv?${busca}`), {
    params: Promise.resolve({ setor }),
  } as never);

describe("GET /api/historico/[setor]/csv (CA6)", () => {
  beforeEach(() => {
    acesso.tablet = null;
    acesso.sessao = null;
    acesso.gravados.length = 0;
  });

  it("sem tablet e sem sessão = 401; tablet de outro setor = 403; setor desconhecido = 404", async () => {
    expect((await pedir("injetora", "periodo=7d&medida=todas")).status).toBe(401);
    acesso.tablet = { tabletId: "t-mon", setorId: "mon" };
    expect((await pedir("injetora", "periodo=7d&medida=todas")).status).toBe(403);
    expect((await pedir("fundicao", "periodo=7d")).status).toBe(404);
  });

  it("com o tablet do setor: text/csv com o nome do arquivo, e o pedido fica em exportacao", async () => {
    acesso.tablet = { tabletId: "t-inj", setorId: "inj" };
    const r = await pedir("injetora", "periodo=7d&medida=todas");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="historico-injetora_7d_todas.csv"');
    expect((await r.text()).split("\r\n")[1]).toMatch(/^09\/11\/2026;/);
    expect(acesso.gravados).toEqual([
      expect.objectContaining({ tabletId: "t-inj", usuarioId: null, tipo: "historico_setor", formato: "csv", setores: ["inj"] }),
    ]);
  });

  it("com sessão de RH: o arquivo da medida; período sem dia = 204", async () => {
    acesso.sessao = { usuarioId: "u-rh" };
    const r = await pedir("injetora", "periodo=7d&medida=3m");
    expect(r.headers.get("content-disposition")).toContain("historico-injetora_7d_3m.csv");
    expect(acesso.gravados).toEqual([expect.objectContaining({ usuarioId: "u-rh", tabletId: null, medidaId: 2 })]);
    expect((await pedir("injetora", "periodo=7d&medida=5m")).status).toBe(204);
  });
});
