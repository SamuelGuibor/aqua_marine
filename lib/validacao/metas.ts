// Entrada da Server Action `salvarMetas` (SCRUM-51). Compartilhado com o cliente: sem `next/*` e sem banco.
import { z } from "zod";

/** Passo e limites do painel Metas (SCRUM-80): "POR DIA" de 10 em 10, mínimo 10 (o banco segura `>= 10`). */
export const META_DIA = { minimo: 10, maximo: 100_000, passo: 10 } as const;

const metaDia = z.number().int().min(META_DIA.minimo).max(META_DIA.maximo);

export const entradaSalvarMetas = z.object({
  /** Dias úteis do mês de hoje (1 a 31; o mínimo "dias passados + 1" é conferido no servidor). */
  diasUteis: z.number().int().min(1).max(31),
  /** Só os setores cujo valor o RH quer gravar; um setor que fica igual ao vigente não grava nada. */
  porSetor: z.object({ inj: metaDia.optional(), mon: metaDia.optional(), tes: metaDia.optional() }),
  /** "Meta por tamanho": id da medida → placas por dia (nulo = sem meta). Guardada, fora das contas. */
  porMedida: z.record(z.string().regex(/^\d{1,3}$/), metaDia.nullable()),
});

export type EntradaSalvarMetas = z.infer<typeof entradaSalvarMetas>;
