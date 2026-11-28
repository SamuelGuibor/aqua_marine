import { describe, expect, it } from "vitest";

import type { EstadoDoSetor } from "../consultas/setor";
import type { ItemFila } from "../validacao/sync";
import { aplicarPendentes, contaOtimista, pendentesRestantes, versaoAlcancou } from "./otimista";

const LOTE = "00000000-0000-4000-8000-000000000001";

function estadoBase(setorId: "inj" | "tes" = "inj"): EstadoDoSetor {
  return {
    setorId,
    nome: "Injetora",
    dia: "2026-11-03",
    versao: "2026-11-03:10",
    atualizadoEm: "2026-11-03T18:00:00.000Z",
    situacao: "rodando",
    config: {} as EstadoDoSetor["config"],
    jornada: null,
    lote: { id: LOTE, dia: "2026-11-03", medidaId: 2, sequencia: 1, abertoEm: "2026-11-03T10:00:00.000Z", totais: [] },
    totais: { valor: 0, porTipo: [], porTipoEMedida: [], primeiroEm: null, ultimoEm: null },
    ultimosRegistros: [],
    mesas: null,
  } as unknown as EstadoDoSetor;
}

const item = (n: number, tipo: ItemFila["tipo"], dados: unknown): ItemFila =>
  ({
    id: `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`,
    seq: n,
    setor: "inj",
    ocorridoEm: `2026-11-03T18:0${n}:00.000Z`,
    tipo,
    dados,
  }) as ItemFila;

const registro = (n: number, tipoRegistro: string, quantidade: 1 | -1, extra: Record<string, unknown> = {}) =>
  item(n, "registro", {
    registroId: `00000000-0000-4000-8000-0000000002${String(n).padStart(2, "0")}`,
    tipoRegistro,
    quantidade,
    natureza: quantidade === 1 ? "toque" : "ajuste",
    medidaId: 2,
    loteId: LOTE,
    ...extra,
  });

describe("estado otimista", () => {
  it("conta como a porta de escrita", () => {
    expect(contaOtimista("inj_boa2", 1)).toEqual({ placas: 1, ciclos: 2 });
    expect(contaOtimista("inj_vazio", 1)).toEqual({ placas: 0, ciclos: 1 });
    expect(contaOtimista("tes_pacote", -1, 8)).toEqual({ placas: -8, ciclos: 0 });
  });

  it("+ placa boa soma no lote, no dia e vira o último registro", () => {
    const e = aplicarPendentes(estadoBase(), [{ item: registro(1, "inj_boa2", 1), versaoAplicada: null }]);
    expect(e.totais.valor).toBe(1);
    expect(e.lote?.totais).toEqual([{ tipo: "inj_boa2", quantidade: 1, placas: 1, ciclos: 2 }]);
    expect(e.ultimosRegistros[0]?.tipo).toBe("inj_boa2");
  });

  it("desfazer compensa o alvo", () => {
    const toque = registro(1, "inj_boa2", 1);
    const alvoId = (toque.dados as { registroId: string }).registroId;
    const e = aplicarPendentes(estadoBase(), [
      { item: toque, versaoAplicada: null },
      { item: item(2, "registro.desfazer", { registroId: "00000000-0000-4000-8000-000000000399", alvoId }), versaoAplicada: null },
    ]);
    expect(e.totais.valor).toBe(0);
    expect(e.ultimosRegistros[0]).toMatchObject({ natureza: "desfazer", estornaId: alvoId });
  });

  it("−1 de pacote devolve as placas do último pacote", () => {
    const e = aplicarPendentes(estadoBase("tes"), [
      { item: registro(1, "tes_pacote", 1, { placasNoPacote: 10 }), versaoAplicada: null },
      { item: registro(2, "tes_pacote", 1, { placasNoPacote: 8 }), versaoAplicada: null },
      { item: registro(3, "tes_pacote", -1), versaoAplicada: null },
    ]);
    expect(e.totais.valor).toBe(10);
  });

  it("fechar lote abre o seguinte zerado com a medida nova", () => {
    const e = aplicarPendentes(estadoBase(), [
      { item: registro(1, "inj_boa2", 1), versaoAplicada: null },
      {
        item: item(2, "lote.fechar", { loteId: LOTE, novoLoteId: "00000000-0000-4000-8000-000000000002", novaMedidaId: 3 }),
        versaoAplicada: null,
      },
    ]);
    expect(e.lote).toMatchObject({ medidaId: 3, sequencia: 2, totais: [] });
    expect(e.totais.valor).toBe(1);
  });

  it("sai da lista quando a leitura alcança a versão aplicada", () => {
    expect(versaoAlcancou("2026-11-03:11", "2026-11-03:11")).toBe(true);
    expect(versaoAlcancou("2026-11-03:10", "2026-11-03:11")).toBe(false);
    expect(versaoAlcancou("2026-11-04:0", "2026-11-03:11")).toBe(true);
    const p = [
      { item: registro(1, "inj_boa2", 1), versaoAplicada: "2026-11-03:11" },
      { item: registro(2, "inj_boa2", 1), versaoAplicada: null },
    ];
    expect(pendentesRestantes({ ...estadoBase(), versao: "2026-11-03:11" }, p)).toHaveLength(1);
  });
});
