// Conta do mês de um setor para o painel Metas (SCRUM-51/80). Pura: sem banco, sem `next/*`, sem relógio.
// Meta do mês = soma da meta vigente em cada dia útil: os dias passados com a meta da época e os restantes
// (hoje incluído) com a meta atual. Com meta única dá meta × dias úteis (270 × 21 = 5.670).
import { pctBarra, pctMeta, precisaPorDia } from "./metas";

export type EntradaContaDoSetor = {
  /** Meta por dia que vale a partir de hoje (a salva ou a que o RH está digitando). */
  metaDia: number;
  /** Soma da meta vigente em cada dia útil já decorrido (hoje não conta). */
  somaPassados: number;
  diasUteis: number;
  /** Dias úteis decorridos, sem contar hoje. */
  decorridos: number;
  /** Placas do mês até ontem. */
  feitoAteOntem: number;
  /** Placas de hoje (dia em andamento). */
  hoje: number;
};

export type ContaDoSetor = {
  metaMes: number;
  restantes: number;
  /** `metaDia × restantes`: a parte do mês que a meta de agora decide. */
  metaRestante: number;
  faltam: number;
  /** `null` sem dias restantes ("precisa — por dia"). */
  precisaDia: number | null;
  pctHoje: number | null;
  barraHoje: number | null;
  pctMes: number | null;
  barraMes: number | null;
};

export function contaDoSetor(e: EntradaContaDoSetor): ContaDoSetor {
  const restantes = Math.max(0, e.diasUteis - e.decorridos);
  const metaRestante = e.metaDia * restantes;
  const metaMes = e.somaPassados + metaRestante;
  return {
    metaMes,
    restantes,
    metaRestante,
    faltam: Math.max(0, metaMes - e.feitoAteOntem),
    precisaDia: precisaPorDia(metaMes, e.feitoAteOntem, restantes),
    pctHoje: pctMeta(e.hoje, e.metaDia),
    barraHoje: pctBarra(e.hoje, e.metaDia),
    pctMes: pctMeta(e.feitoAteOntem, metaMes),
    barraMes: pctBarra(e.feitoAteOntem, metaMes),
  };
}

/** Menor valor de "dias úteis" que o painel aceita: os já passados + 1 (hoje ainda é dia útil). */
export const minimoDiasUteis = (decorridos: number) => Math.min(31, decorridos + 1);

/** Dias de segunda a sexta do mês antes de `hoje`, em `AAAA-MM-DD` (os "dias passados" do calendário). */
export function diasUteisPassados(ano: number, mes: number, hoje: string): string[] {
  const dias: string[] = [];
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  for (let d = 1; d <= ultimo; d++) {
    const dia = `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (dia >= hoje) break;
    const semana = new Date(Date.UTC(ano, mes - 1, d)).getUTCDay();
    if (semana !== 0 && semana !== 6) dias.push(dia);
  }
  return dias;
}
