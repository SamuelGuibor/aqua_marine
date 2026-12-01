// As Server Actions de correção (SCRUM-73 CA7): RH e Admin; sem sessão é recusado antes de abrir a transação.
import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({ papel: "rh" as "rh" | "admin" | null, transacoes: 0, tags: [] as string[] }));

vi.mock("next/cache", () => ({ updateTag: (t: string) => estado.tags.push(t) }));
vi.mock("@/lib/auditoria/origem", () => ({ origemDaRequisicao: async () => ({ ip: null, userAgent: null }) }));
vi.mock("@/lib/auth/acesso", async () => {
  class AcessoNegado extends Error {
    motivo = "sem_permissao";
  }
  return {
    AcessoNegado,
    exigirRH: async () => {
      if (estado.papel === null) throw new AcessoNegado();
      return { usuarioId: `u-${estado.papel}`, nome: "Quem", papel: estado.papel };
    },
  };
});
vi.mock("@/lib/db/cliente", () => ({
  transacao: async (fn: (tx: unknown) => Promise<unknown>) => {
    estado.transacoes++;
    return fn({});
  },
}));
vi.mock("@/lib/dominio/correcoes", () => ({
  aplicarCorrecao: async () => ({ ok: true, tipo: "correcao", repetido: false, mexeuEmPacotes: true, invalidar: ["dia:tes:2026-11-04", "mes:tes:2026-11", "estoque", "op"] }),
  marcarRevisado: async () => ({ ok: true, invalidar: ["dia:mon:2026-11-06", "mes:mon:2026-11"] }),
}));

const { corrigirRegistro, lancarDia, marcarRevisado } = await import("./correcao-registro");

const pedido = {
  id: "30000000-0000-4000-8000-000000000001",
  setorId: "tes",
  dia: "2026-11-04",
  motivo: "Pacote esquecido",
  inicio: null,
  termino: null,
  totais: { tes: [{ medidaId: 2, pacotes: 34, placasPorPacote: 10, caninho: 5, cabecote: 30 }] },
};

beforeEach(() => {
  estado.transacoes = 0;
  estado.tags.length = 0;
});

describe("correção do registro · permissão", () => {
  it("sem sessão de RH ou Admin é recusado e nada é gravado", async () => {
    estado.papel = null;
    expect(await corrigirRegistro(pedido)).toEqual({ ok: false, erro: "sem_permissao" });
    expect(await lancarDia(pedido)).toEqual({ ok: false, erro: "sem_permissao" });
    expect(await marcarRevisado({ setorId: "mon", dia: "2026-11-06" })).toEqual({ ok: false, erro: "sem_permissao" });
    expect(estado.transacoes).toBe(0);
  });

  it("o RH também corrige", async () => {
    estado.papel = "rh";
    expect(await corrigirRegistro(pedido)).toEqual({ ok: true, tipo: "correcao", mexeuEmPacotes: true });
  });

  it("o Admin grava e expira as tags do dia, do mês e do estoque", async () => {
    estado.papel = "admin";
    expect(await corrigirRegistro(pedido)).toEqual({ ok: true, tipo: "correcao", mexeuEmPacotes: true });
    expect(estado.tags).toEqual(["dia:tes:2026-11-04", "mes:tes:2026-11", "estoque", "op"]);
    expect(await marcarRevisado({ setorId: "mon", dia: "2026-11-06" })).toEqual({ ok: true });
    expect(estado.transacoes).toBe(2);
  });

  it("corpo inválido não abre transação", async () => {
    estado.papel = "admin";
    expect(await corrigirRegistro({ ...pedido, id: "x" })).toEqual({ ok: false, erro: "invalido" });
    expect(estado.transacoes).toBe(0);
  });
});
