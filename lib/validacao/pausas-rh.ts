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

/** Minutos sem contar até o tablet avisar (SCRUM-79): 5 a 60, de 5 em 5 (o banco segura 5..60). */
export const MINUTOS_AVISO = { minimo: 5, maximo: 60, passo: 5 } as const;

/** Nome de motivo: sem espaços nas pontas, não vazio. */
export const LIMITE_NOME_MOTIVO = 60;

const setor = z.enum(["inj", "mon", "tes"]);
const minutos = z
  .number()
  .int()
  .min(MINUTOS_AVISO.minimo)
  .max(MINUTOS_AVISO.maximo)
  .refine((m) => m % MINUTOS_AVISO.passo === 0);

export const entradaMotivosERegras = z.object({
  /** Só os setores cujo valor mudou (os outros podem vir iguais: não gravam nada). */
  minutos: z.object({ inj: minutos.optional(), mon: minutos.optional(), tes: minutos.optional() }),
  /** Motivos novos, no fim da lista do setor (setor nulo nas categorias de lista única). */
  novos: z
    .array(z.object({ categoriaId: z.string().trim().min(1).max(40), setorId: setor.nullable(), nome: z.string().max(200) }))
    .max(50),
  /** Ids de motivos a desativar. */
  desativar: z.array(z.uuid()).max(200),
});

export type EntradaMotivosERegras = z.infer<typeof entradaMotivosERegras>;
