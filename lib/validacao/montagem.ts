// Corpo de `POST /api/tablet/montagem` (SCRUM-53 painel de Mesas, SCRUM-55 Operadoras).
// Compartilhado com o cliente: sem `next/*` e sem banco. Cada ação leva `id` (UUID gerado no aparelho
// a cada clique): o mesmo `id` duas vezes aplica uma vez só.
import { z } from "zod";

const base = { id: z.uuid() };

/** Nome de operadora: sem espaços nas pontas, não vazio. */
export const nomeDeOperadora = z.string().trim().min(1).max(80);

export const acaoMontagem = z.discriminatedUnion("acao", [
  /** Troca (ou tira, com `null`) a operadora da mesa. */
  z.object({ ...base, acao: z.literal("mesa.operadora"), mesaId: z.uuid(), operadoraId: z.uuid().nullable() }),
  /** Troca (ou tira, com `null`) a medida da mesa. */
  z.object({
    ...base,
    acao: z.literal("mesa.medida"),
    mesaId: z.uuid(),
    medidaId: z.number().int().positive().nullable(),
  }),
  /** Cria a mesa com o próximo número; `mesaId` é o id da mesa nova (gerado no aparelho). */
  z.object({ ...base, acao: z.literal("mesa.criar"), mesaId: z.uuid() }),
  /** `quantidade` = total de hoje desejado na mesa; grava a diferença com o motivo. */
  z.object({
    ...base,
    acao: z.literal("mesa.corrigir"),
    mesaId: z.uuid(),
    quantidade: z.number().int().min(0).max(100_000),
    motivo: z.string().trim().min(1).max(500),
  }),
  /** `operadoraId` é o id da operadora nova (gerado no aparelho). */
  z.object({ ...base, acao: z.literal("operadora.criar"), operadoraId: z.uuid(), nome: nomeDeOperadora }),
  /** Desativa e solta das mesas; nada é apagado. */
  z.object({ ...base, acao: z.literal("operadora.remover"), operadoraId: z.uuid() }),
]);

export type AcaoMontagem = z.infer<typeof acaoMontagem>;
export type TipoAcaoMontagem = AcaoMontagem["acao"];

export type ErroMontagem = "nome_repetido" | "dado_invalido" | "nao_encontrado" | "mesa_sem_configuracao";

/** `versao` = `AAAA-MM-DD:versao` do setor `mon` depois da escrita (o mesmo formato do sync). */
export type RespostaMontagem = { ok: true; versao: string } | { ok: false; erro: ErroMontagem };
