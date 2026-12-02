import { describe, expect, it } from "vitest";

import type { FiltrosExportar } from "../dominio/exportar";
import {
  conferirTokenDeImpressao,
  gerarTokenDeImpressao,
  segredoDeImpressao,
  VALIDADE_DO_TOKEN_MS,
} from "./token-impressao";

const SEGREDO = segredoDeImpressao({ AUTH_SECRET: "x".repeat(44) }) as string;
const OUTRO = segredoDeImpressao({ AUTH_SECRET: "y".repeat(44) }) as string;
const AGORA = new Date("2026-12-02T12:00:00Z");

const filtros: FiltrosExportar = {
  tipo: "mensal",
  periodo: { tipo: "datas", de: "2026-11-01", ate: "2026-11-30" },
  medida: null,
  setores: ["inj", "mon", "tes"],
  secoes: ["resumo", "setor"],
  formato: "pdf",
};

describe("segredoDeImpressao", () => {
  it("sem AUTH_SECRET ou com segredo curto não há segredo", () => {
    expect(segredoDeImpressao({})).toBeNull();
    expect(segredoDeImpressao({ AUTH_SECRET: "curto" })).toBeNull();
    expect(segredoDeImpressao({ AUTH_SECRET: "  " })).toBeNull();
  });

  it("é derivado: não devolve o AUTH_SECRET e muda com ele", () => {
    const base = "z".repeat(40);
    expect(segredoDeImpressao({ AUTH_SECRET: base })).not.toBe(base);
    expect(SEGREDO).not.toBe(OUTRO);
  });
});

describe("token de impressão", () => {
  const token = gerarTokenDeImpressao({ filtros, geradoEm: AGORA }, SEGREDO, AGORA);

  it("volta os mesmos filtros e o instante do pedido", () => {
    const carga = conferirTokenDeImpressao(token, SEGREDO, AGORA);
    expect(carga?.filtros).toEqual(filtros);
    expect(carga?.geradoEm.toISOString()).toBe(AGORA.toISOString());
  });

  it("vale até 5 minutos e não depois", () => {
    expect(conferirTokenDeImpressao(token, SEGREDO, new Date(AGORA.getTime() + VALIDADE_DO_TOKEN_MS))).not.toBeNull();
    expect(conferirTokenDeImpressao(token, SEGREDO, new Date(AGORA.getTime() + VALIDADE_DO_TOKEN_MS + 1))).toBeNull();
  });

  it("recusa ausente, vazio e malformado", () => {
    for (const ruim of [undefined, null, "", "abc", "a.b", `${token}.x`, token.replace(".", "")]) {
      expect(conferirTokenDeImpressao(ruim, SEGREDO, AGORA)).toBeNull();
    }
  });

  it("recusa assinatura de outro segredo", () => {
    expect(conferirTokenDeImpressao(token, OUTRO, AGORA)).toBeNull();
  });

  it("recusa carga alterada, mesmo com a assinatura antiga", () => {
    const [corpo, assinatura] = token.split(".");
    const alterado = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8"));
    alterado.f.medida = 2;
    const novo = Buffer.from(JSON.stringify(alterado)).toString("base64url");
    expect(conferirTokenDeImpressao(`${novo}.${assinatura}`, SEGREDO, AGORA)).toBeNull();
  });

  it("recusa filtros inválidos e período não resolvido, mesmo bem assinados", () => {
    const semPeriodo = gerarTokenDeImpressao({ filtros: { ...filtros, periodo: { tipo: "mes" } }, geradoEm: AGORA }, SEGREDO, AGORA);
    expect(conferirTokenDeImpressao(semPeriodo, SEGREDO, AGORA)).toBeNull();
    const semSetor = gerarTokenDeImpressao({ filtros: { ...filtros, setores: ["xxx" as never] }, geradoEm: AGORA }, SEGREDO, AGORA);
    expect(conferirTokenDeImpressao(semSetor, SEGREDO, AGORA)).toBeNull();
  });
});
