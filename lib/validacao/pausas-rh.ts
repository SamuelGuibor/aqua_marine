// Entradas das Server Actions de RH · Pausas (SCRUM-78 e SCRUM-79). Compartilhado com o cliente: sem `next/*` e
// sem banco.
import { z } from "zod";

/** Limite da descrição do RH (decisão do SCRUM-78; o banco não limita). */
export const LIMITE_DESCRICAO_RH = 280;

export const entradaClassificar = z.object({
  pausaId: z.uuid(),
  categoriaId: z.string().trim().min(1).max(40),
  motivoId: z.uuid().nullable(),
  descricao: z.string().max(2_000).nullable(),
});

export type EntradaClassificar = z.infer<typeof entradaClassificar>;
