// Entradas das Server Actions de RH · Pedidos e estoque (SCRUM-74, 75, 76). As regras de verdade (saldo, reserva,
// estado) ficam em lib/dominio/estoque-escrita.ts; aqui só o formato.
import { z } from "zod";

const inteiro = z.number().int();
const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const texto = z.string().max(500).nullable();

export const dadosOP = z.object({
  id: z.uuid(),
  cliente: texto,
  medidaId: inteiro.min(1).max(32767),
  pedidos: inteiro,
  dataEntrega: dia.nullable(),
  observacao: texto,
});

export const dadosExpedicao = z.object({ id: z.uuid(), opId: z.uuid(), pacotes: inteiro, dia });

export const dadosAjuste = z.object({
  id: z.uuid(),
  medidaId: inteiro.min(1).max(32767),
  pacotes: inteiro,
  placas: inteiro,
  motivo: z.string().max(500),
});

export const dadosMinimos = z.object({
  porMedida: z.array(z.object({ medidaId: inteiro.min(1).max(32767), minimo: inteiro.min(0).max(100_000).nullable() })).max(20),
});
