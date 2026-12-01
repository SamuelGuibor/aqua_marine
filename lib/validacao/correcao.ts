// Corpo das Server Actions de correção do registro (SCRUM-73). Compartilhado com o cliente: sem `next/*` e sem banco.
import { z } from "zod";

const contagem = z.number().int().min(0).max(100_000);
const setor = z.enum(["inj", "mon", "tes"]);
const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable();

export const pedidoCorrecao = z.object({
  /** Gerado no aparelho a cada "Salvar correção" (idempotência). */
  id: z.uuid(),
  setorId: setor,
  dia,
  motivo: z.string().max(500),
  inicio: hora,
  termino: hora,
  totais: z.object({
    inj: z
      .array(
        z.object({
          medidaId: z.number().int().positive(),
          boas: contagem,
          vazios: contagem,
          perdas: z.object({
            inj_perda_can_total: contagem,
            inj_perda_cab_meio: contagem,
            inj_perda_cab_total: contagem,
            inj_perda_can_meio: contagem,
          }),
        }),
      )
      .optional(),
    mon: z.array(z.object({ medidaId: z.number().int().positive(), operadoraId: z.uuid().nullable(), placas: contagem })).optional(),
    tes: z
      .array(
        z.object({
          medidaId: z.number().int().positive(),
          pacotes: contagem.nullable(),
          placasPorPacote: z.number().int().min(1).max(30).nullable(),
          caninho: contagem,
          cabecote: contagem,
        }),
      )
      .optional(),
    operadoras: z.number().int().min(1).max(50).nullable().optional(),
  }),
});

export const pedidoRevisado = z.object({ setorId: setor, dia });

/** "Corrigir lote/pacote" no histórico do setor: os totais de cada medida do lote, no formato da correção do dia. */
export const pedidoCorrecaoLote = z.object({
  id: z.uuid(),
  loteId: z.uuid(),
  motivo: z.string().max(500),
  totais: pedidoCorrecao.shape.totais.pick({ inj: true, tes: true }),
});
