// "Gerado em dd/mm/aaaa às hh:mm" (fuso da fábrica): o texto do rodapé da prévia e do PDF (SCRUM-83).
// Puro: sem banco e sem `next/*`, serve ao app e aos testes.
import { FUSO } from "../dominio/calendario";

export function dataHoraDoRodape(quando: Date): string {
  const data = quando.toLocaleDateString("pt-BR", { timeZone: FUSO });
  const hora = quando.toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
  return `${data} às ${hora}`;
}

/** O rodapé do PDF sem a numeração (o Chromium acrescenta "página N de M" em cada página). */
export const rodapeDoPdf = (quando: Date) => `Gerado em ${dataHoraDoRodape(quando)}`;
