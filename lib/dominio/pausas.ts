// Parada do setor (SCRUM-47): a regra que diz se o setor está rodando, pausado, parado sem motivo, sem
// produção ou fechado, e os tempos do dia (refeição, parado, ativo). Pura (sem banco, `next/*` ou relógio):
// roda no servidor (`/api/agora`, `/api/tablet/estado`) e no tablet (o aviso de parada do SCRUM-60).
// As escritas (`pausa.iniciar`, `pausa.encerrar`, `aviso.dispensar` e a lacuna) estão em `pausas-escrita.ts`.
import type { SetorId } from "./tablets";

/** `setor_config.minutos_aviso_parada` do seed; vale quando o setor não tem linha de configuração. */
export const MINUTOS_AVISO_PADRAO: Readonly<Record<SetorId, number>> = { inj: 15, mon: 15, tes: 15 };

/** Nome que a tela mostra quando a pausa aberta não tem categoria. */
export const SEM_MOTIVO = "Sem motivo";

export type PausaAberta = {
  /** `pausa.id` (o `Retomar` encerra esta). */
  id?: string;
  /** `pausa_categoria.nome`; `null` = pausa sem categoria ("Sem motivo"). */
  categoria: string | null;
  /** `pausa.motivo_texto`. */
  motivo: string | null;
  inicio: Date;
  planejada: boolean;
};

export type EntradaParada = {
  agora: Date;
  /** A jornada de hoje está fechada. */
  fechado: boolean;
  /** Último toque (`natureza = 'toque'`) de hoje no setor; `null` = nenhum registro hoje. */
  ultimoRegistroEm: Date | null;
  /** Pausa com `fim` nulo do setor. */
  pausaAberta: PausaAberta | null;
  /** Maior `pausa.fim` do setor. */
  fimUltimaPausa: Date | null;
  /** Maior `aviso_dispensado.dispensado_em` do setor. */
  ultimaDispensa: Date | null;
  /** `setor_config.minutos_aviso_parada`. */
  minutosLimite: number;
};

export type EstadoParada =
  | { tipo: "fechado" }
  | { tipo: "sem_producao" }
  | {
      tipo: "rodando";
      /** Última atividade e a hora em que vira `parado_sem_motivo` se nada acontecer. */
      ultimaAtividadeEm: Date;
      avisoEm: Date;
    }
  | { tipo: "pausado"; id?: string; categoria: string; motivo: string | null; desde: Date; planejada: boolean }
  | { tipo: "parado_sem_motivo"; desde: Date; avisoEm: Date; minutosLimite: number };

const maior = (...datas: (Date | null)[]): Date | null =>
  datas.reduce<Date | null>((m, d) => (d && (!m || d.getTime() > m.getTime()) ? d : m), null);

/**
 * Última atividade = o maior entre o último registro, o fim da última pausa e a última dispensa do
 * aviso ("Não parou" reinicia a contagem). `null` sem registro.
 */
export function ultimaAtividade(e: Pick<EntradaParada, "ultimoRegistroEm" | "fimUltimaPausa" | "ultimaDispensa">) {
  return maior(e.ultimoRegistroEm, e.fimUltimaPausa, e.ultimaDispensa);
}

/**
 * `fechado` > `pausado` > `parado_sem_motivo` > `sem_producao` / `rodando`.
 * Só existe parada com o dia aberto, com registro hoje e sem pausa aberta; ela começa quando passam
 * `minutosLimite` (inclusive) desde a última atividade, e `desde` é a última atividade (não o aviso).
 */
export function detectarParada(e: EntradaParada): EstadoParada {
  if (e.fechado) return { tipo: "fechado" };
  if (e.pausaAberta) {
    const p = e.pausaAberta;
    return {
      tipo: "pausado",
      ...(p.id ? { id: p.id } : {}),
      categoria: p.categoria ?? SEM_MOTIVO,
      motivo: p.motivo,
      desde: p.inicio,
      planejada: p.planejada,
    };
  }
  if (!e.ultimoRegistroEm) return { tipo: "sem_producao" };

  const desde = ultimaAtividade(e)!;
  const avisoEm = new Date(desde.getTime() + e.minutosLimite * 60_000);
  if (e.agora.getTime() >= avisoEm.getTime()) {
    return { tipo: "parado_sem_motivo", desde, avisoEm, minutosLimite: e.minutosLimite };
  }
  return { tipo: "rodando", ultimaAtividadeEm: desde, avisoEm };
}

/** Texto curto da pausa: o motivo, ou o nome da categoria quando ela não tem motivo (`Outro`, "Sem motivo"). */
export const textoDaPausa = (p: { categoria: string; motivo: string | null }) => p.motivo ?? p.categoria;

export type PausaDoDia = { inicio: Date; fim: Date | null; planejada: boolean };

export type TemposDoDia = {
  /** Soma das pausas planejadas (Refeição), em minutos. */
  refeicaoMin: number;
  /** Soma das pausas não planejadas, inclusive as "Sem motivo", em minutos. */
  paradoMin: number;
  /** Duração do dia − refeição − parado. */
  ativoMin: number;
};

/**
 * Tempos do dia entre `inicio` e `fim` (a pausa aberta vai até `fim`). Cada pausa conta só a parte dentro
 * do dia; pausas que se sobrepõem não contam duas vezes (a planejada vence no trecho em comum).
 */
export function temposDoDia(inicio: Date, fim: Date, pausas: readonly PausaDoDia[]): TemposDoDia {
  const a = inicio.getTime();
  const b = Math.max(a, fim.getTime());
  const trechos = (planejada: boolean) =>
    pausas
      .filter((p) => p.planejada === planejada)
      .map((p) => [Math.max(a, p.inicio.getTime()), Math.min(b, (p.fim ?? fim).getTime())] as const)
      .filter(([i, f]) => f > i)
      .toSorted((x, y) => x[0] - y[0]);
  const unir = (lista: (readonly [number, number])[]) => {
    const out: [number, number][] = [];
    for (const [i, f] of lista) {
      const ult = out.at(-1);
      if (ult && i <= ult[1]) ult[1] = Math.max(ult[1], f);
      else out.push([i, f]);
    }
    return out;
  };
  const plan = unir(trechos(true));
  const soma = (l: [number, number][]) => l.reduce((s, [i, f]) => s + (f - i), 0);
  // O parado é o não planejado fora dos trechos planejados.
  let parado = 0;
  for (const [i, f] of unir(trechos(false))) {
    let dentro = 0;
    for (const [pi, pf] of plan) dentro += Math.max(0, Math.min(f, pf) - Math.max(i, pi));
    parado += f - i - dentro;
  }
  const min = (ms: number) => Math.round(ms / 60_000);
  const refeicaoMin = min(soma(plan));
  const paradoMin = min(parado);
  return { refeicaoMin, paradoMin, ativoMin: Math.max(0, min(b - a) - refeicaoMin - paradoMin) };
}
