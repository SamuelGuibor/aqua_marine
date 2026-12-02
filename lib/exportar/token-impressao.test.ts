import { describe, expect, it } from "vitest";

import type { FiltrosExportar } from "../dominio/exportar";
import {
  conferirTokenDeImpressao,
  gerarTokenDeImpressao,
  podeAbrirImpressao,
  segredoDeImpressao,
  VALIDADE_DO_TOKEN_MS,
} from "./token-impressao";

const SEGREDO = segredoDeImpressao({ AUTH_SECRET: "x".repeat(44) }) as string;
const OUTRO = segredoDeImpressao({ AUTH_SECRET: "y".repeat(44) }) as string;
const AGORA = new Date("2026-12-02T12:00:00Z");

const trecho = { de: "2026-11-01", ate: "2026-11-30" };
const filtros: FiltrosExportar = {
  tipo: "mensal",
  periodo: { tipo: "anterior" },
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
  const token = gerarTokenDeImpressao({ filtros, trecho, geradoEm: AGORA }, SEGREDO, AGORA);

  it("volta os mesmos filtros, o trecho e o instante do pedido", () => {
    const carga = conferirTokenDeImpressao(token, SEGREDO, AGORA);
    expect(carga?.filtros).toEqual(filtros);
    expect(carga?.trecho).toEqual(trecho);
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

  it("recusa filtros ou trecho inválidos, mesmo bem assinados", () => {
    const semSetor = gerarTokenDeImpressao({ filtros: { ...filtros, setores: ["xxx" as never] }, trecho, geradoEm: AGORA }, SEGREDO, AGORA);
    expect(conferirTokenDeImpressao(semSetor, SEGREDO, AGORA)).toBeNull();
    const invertido = gerarTokenDeImpressao({ filtros, trecho: { de: "2026-11-30", ate: "2026-11-01" }, geradoEm: AGORA }, SEGREDO, AGORA);
    expect(conferirTokenDeImpressao(invertido, SEGREDO, AGORA)).toBeNull();
    const torto = gerarTokenDeImpressao({ filtros, trecho: { de: "ontem", ate: "hoje" }, geradoEm: AGORA }, SEGREDO, AGORA);
    expect(conferirTokenDeImpressao(torto, SEGREDO, AGORA)).toBeNull();
  });
});

describe("podeAbrirImpressao (o que o proxy confere)", () => {
  const token = gerarTokenDeImpressao({ filtros, trecho, geradoEm: AGORA }, SEGREDO, AGORA);

  it("abre o tipo do token com o token válido", () => {
    expect(podeAbrirImpressao("/relatorio/mensal", token, SEGREDO, AGORA)).toBe(true);
    expect(podeAbrirImpressao("/relatorio/mensal/", token, SEGREDO, AGORA)).toBe(true);
  });

  it("nega sem token, adulterado, vencido, de outro tipo, de outro caminho e sem segredo", () => {
    const tarde = new Date(AGORA.getTime() + VALIDADE_DO_TOKEN_MS + 1);
    expect(podeAbrirImpressao("/relatorio/mensal", null, SEGREDO, AGORA)).toBe(false);
    expect(podeAbrirImpressao("/relatorio/mensal", token.slice(0, -2) + "xx", SEGREDO, AGORA)).toBe(false);
    expect(podeAbrirImpressao("/relatorio/mensal", token, SEGREDO, tarde)).toBe(false);
    expect(podeAbrirImpressao("/relatorio/perdas", token, SEGREDO, AGORA)).toBe(false);
    expect(podeAbrirImpressao("/relatorio", token, SEGREDO, AGORA)).toBe(false);
    expect(podeAbrirImpressao("/relatorio/mensal/outro", token, SEGREDO, AGORA)).toBe(false);
    expect(podeAbrirImpressao("/relatorio/mensal", token, null, AGORA)).toBe(false);
  });
});
