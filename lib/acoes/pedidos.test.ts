// As Server Actions de RH · Pedidos (SCRUM-75): o papel é conferido antes da validação, como em RH · Pausas. Sem
// sessão, mesmo um pedido inválido é barrado (`AcessoNegado`), não respondido com `dado_invalido`.
import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({ papel: null as "rh" | null, transacoes: 0, tags: [] as string[] }));

vi.mock("next/cache", () => ({ updateTag: (t: string) => estado.tags.push(t) }));
vi.mock("@/lib/auditoria/origem", () => ({ origemDaRequisicao: async () => ({ ip: null, userAgent: null }) }));
vi.mock("@/lib/auth/acesso", async () => {
  class AcessoNegado extends Error {
    motivo = "sem_sessao";
  }
  return {
    AcessoNegado,
    exigirRH: async () => {
      if (!estado.papel) throw new AcessoNegado();
      return { usuarioId: "u-rh", nome: "RH", papel: "rh" };
    },
  };
});
vi.mock("@/lib/db/cliente", () => ({
  transacao: async (fn: (tx: unknown) => Promise<unknown>) => {
    estado.transacoes++;
    return fn({});
  },
}));
vi.mock("@/lib/dominio/estoque-escrita", () => {
  const ok = async () => ({ ok: true });
  return { ajustarEstoque: ok, cancelarOP: ok, criarOP: ok, definirMinimos: ok, editarOP: ok, expedirOP: ok };
});

const acoes = await import("./pedidos");

beforeEach(() => {
  estado.transacoes = 0;
  estado.tags.length = 0;
});

const todas = [acoes.criarOP, acoes.editarOP, acoes.cancelarOP, acoes.registrarExpedicao, acoes.ajustarEstoque, acoes.definirMinimos];

describe("RH · Pedidos · papel antes do zod", () => {
  it("sem sessão, um pedido inválido é barrado pelo papel (não vira dado_invalido)", async () => {
    estado.papel = null;
    for (const acao of todas) await expect(acao({ lixo: true })).rejects.toMatchObject({ motivo: "sem_sessao" });
    expect(estado.transacoes).toBe(0);
  });

  it("com papel, o pedido inválido volta dado_invalido sem abrir transação", async () => {
    estado.papel = "rh";
    for (const acao of todas) expect(await acao({ lixo: true })).toEqual({ ok: false, erro: "dado_invalido" });
    expect(estado.transacoes).toBe(0);
  });
});
