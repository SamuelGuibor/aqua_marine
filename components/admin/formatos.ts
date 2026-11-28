// Datas das telas do Admin em texto, no fuso da fábrica. Puro: o "agora" vem de quem chama
// (a página, no servidor), e a vista recebe o texto pronto.
import { formatarDataCompleta, formatarHora } from "@/lib/formatar";
import { diaDe } from "@/lib/dominio/tempo";

function diaAnterior(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d - 1)).toISOString().slice(0, 10);
}

/** "Hoje, 09:49" · "Ontem, 18:02" · "26/11/2026, 18:02". */
export function quandoCurto(instante: Date, agora: Date): string {
  const dia = diaDe(instante);
  const hoje = diaDe(agora);
  const hora = formatarHora(instante);
  if (dia === hoje) return `Hoje, ${hora}`;
  if (dia === diaAnterior(hoje)) return `Ontem, ${hora}`;
  return `${formatarDataCompleta(instante)}, ${hora}`;
}

/** "28/11/2026 às 09:49:57". */
export function quandoCompleto(instante: Date): string {
  return `${formatarDataCompleta(instante)} às ${formatarHora(instante, true)}`;
}

export const NOME_DO_PAPEL: Record<"rh" | "admin", string> = { rh: "RH", admin: "Administração" };
