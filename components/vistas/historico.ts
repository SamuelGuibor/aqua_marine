// Textos dos históricos (SCRUM-63, 64, 65): horário, meta, data e a busca de dia. Puros: servem a vista no servidor
// e a casca no aparelho (a busca filtra a lista já carregada). As contas vêm de lib/dominio/historico.ts.
import type { DiaDoHistorico } from "@/lib/dominio/historico";
import { formatarDuracao, formatarHora, formatarNumero } from "@/lib/formatar";

export type TomDoHorario = "acao" | "atencao" | "perda";

/** `09/11`. */
export const dataCurta = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** `segunda`, ou `terça · hoje`. */
export const semanaDoDia = (d: Pick<DiaDoHistorico, "semana" | "ehHoje">) => (d.ehHoje ? `${d.semana} · hoje` : d.semana);

/** `0h38`, `7h37` (Teste & Embalagem escreve as horas sempre). */
export function formatarHm(minutos: number): string {
  const total = Math.max(0, Math.round(minutos));
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")}`;
}

/**
 * Linha do horário: `07:09 → 17:51 · 10h34 produtivas`, `07:00 → em andamento · 2h21`, `sem horário · fechado 18:00`,
 * `— → 06:58 · fechado com zero`. `duracao` escolhe o formato do tempo (padrão `10h34` / `7min`).
 */
export function horarioDoDia(
  d: DiaDoHistorico,
  duracao: (min: number) => string = formatarDuracao,
): { texto: string; tom: TomDoHorario } {
  const hora = (v: string | null) => (v ? formatarHora(v) : "—");
  if (d.fechadoComZero && !d.inicio) return { texto: `— → ${hora(d.fechadaEm)} · fechado com zero`, tom: "perda" };
  if (d.semHorario) {
    return { texto: d.fechadaEm ? `sem horário · fechado ${hora(d.fechadaEm)}` : "sem horário", tom: "atencao" };
  }
  const tempo = d.produtivoMin === null ? "" : ` · ${duracao(d.produtivoMin)}`;
  if (d.emAndamento) return { texto: `${hora(d.inicio)} → em andamento${tempo}`, tom: "acao" };
  return { texto: `${hora(d.inicio)} → ${hora(d.termino)}${tempo}${tempo ? " produtivas" : ""}`, tom: "acao" };
}

/**
 * Texto da barra da meta (sempre contra o dia todo): `+6 acima da meta de 270`, `meta de 270 batida`,
 * `faltaram 40 para a meta de 270` e, no dia em andamento, `faltam 143 para a meta de 270`.
 * `unidade` vai depois do número da meta (`270 embaladas`).
 */
export function textoDaMeta(d: DiaDoHistorico, unidade?: string): { texto: string; batida: boolean } {
  const meta = `${formatarNumero(d.meta)}${unidade ? ` ${unidade}` : ""}`;
  if (d.acima !== null && d.acima > 0) return { texto: `+${formatarNumero(d.acima)} acima da meta de ${meta}`, batida: true };
  if (d.acima === 0) return { texto: `meta de ${meta} batida`, batida: true };
  const falta = formatarNumero(d.faltam ?? 0);
  return { texto: `${d.emAndamento ? "faltam" : "faltaram"} ${falta} para a meta de ${meta}`, batida: false };
}

// ---------------------------------------------------------------------------
// Busca de dia (Teste & Embalagem, SCRUM-65)
// ---------------------------------------------------------------------------

/** O que a busca olha em cada dia. */
export type CamposDaBusca = { dia: string; semana: string; ehHoje: boolean };

export const semAcento = (texto: string) =>
  texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

/** Palavras da busca, sem acento e em minúsculas. */
export const termosDaBusca = (q: string) => semAcento(q).split(/\s+/).filter(Boolean);

/**
 * Cada palavra precisa casar: 1 ou 2 dígitos = dia do mês (`5` casa com 05/11); começa com dígito = começo de
 * `dd/mm` (`21/1`); texto = começo do dia da semana, sem acento (`sex`, `terca`) ou `hoje`.
 */
export function casaBusca(termos: readonly string[], c: CamposDaBusca): boolean {
  const ddmm = dataCurta(c.dia);
  return termos.every((t) => {
    if (/^\d{1,2}$/.test(t)) return Number(ddmm.slice(0, 2)) === Number(t);
    if (/^\d/.test(t)) return ddmm.startsWith(t);
    return semAcento(c.semana).startsWith(t) || (c.ehHoje && "hoje".startsWith(t));
  });
}

/** `3 de 20 dias` (`dia` no singular com 1); vazio sem termo. */
export function contadorDaBusca(achados: number, total: number, termos: readonly string[]): string {
  return termos.length ? `${achados} de ${total} ${total === 1 ? "dia" : "dias"}` : "";
}

/** Mensagem de busca sem resultado, com o termo entre aspas curvas. */
export const textoSemAchado = (q: string) =>
  `Nenhum dia encontrado para “${q.trim()}”. Tente o dia do mês (21) ou o dia da semana (sexta), ou limpe a busca.`;
