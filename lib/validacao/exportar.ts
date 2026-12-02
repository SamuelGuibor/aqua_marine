// Entrada da Server Action `gerarExportacao` (SCRUM-81). Compartilhado com o cliente: sem `next/*` e sem banco.
import { z } from "zod";

import { FORMATOS_EXPORTAR, SECOES, TIPOS_EXPORTAR } from "../dominio/exportar";

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const entradaExportar = z.object({
  tipo: z.enum(TIPOS_EXPORTAR),
  periodo: z.discriminatedUnion("tipo", [
    z.object({ tipo: z.literal("mes") }),
    z.object({ tipo: z.literal("anterior") }),
    z.object({ tipo: z.literal("7d") }),
    z.object({ tipo: z.literal("datas"), de: dia, ate: dia }),
  ]),
  medida: z.number().positive().max(20).nullable(),
  setores: z.array(z.enum(["inj", "mon", "tes"])).max(3),
  secoes: z.array(z.enum(SECOES)).max(6),
  formato: z.enum(FORMATOS_EXPORTAR),
});
