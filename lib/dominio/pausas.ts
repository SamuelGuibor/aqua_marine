// Parada do setor (SCRUM-47, parte de leitura): a regra que diz se o setor está rodando, pausado,
// parado sem motivo, sem produção ou fechado. Pura (sem banco, `next/*` ou relógio): roda no servidor
// (`/api/agora`, `/api/tablet/estado`) e no tablet. As operações de pausa (`pausa.iniciar`,
// `pausa.encerrar`, `aviso.dispensar`), a lacuna sem resposta e `temposDoDia` ficam no SCRUM-47.
import type { SetorId } from "./tablets";

/** `setor_config.minutos_aviso_parada` do seed; vale quando o setor não tem linha de configuração. */
export const MINUTOS_AVISO_PADRAO: Readonly<Record<SetorId, number>> = { inj: 10, mon: 15, tes: 15 };

/** Nome que a tela mostra quando a pausa aberta não tem categoria. */
export const SEM_MOTIVO = "Sem motivo";

export type PausaAberta = {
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
  | { tipo: "pausado"; categoria: string; motivo: string | null; desde: Date; planejada: boolean }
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
    return { tipo: "pausado", categoria: p.categoria ?? SEM_MOTIVO, motivo: p.motivo, desde: p.inicio, planejada: p.planejada };
  }
  if (!e.ultimoRegistroEm) return { tipo: "sem_producao" };

  const desde = ultimaAtividade(e)!;
  const avisoEm = new Date(desde.getTime() + e.minutosLimite * 60_000);
  if (e.agora.getTime() >= avisoEm.getTime()) {
    return { tipo: "parado_sem_motivo", desde, avisoEm, minutosLimite: e.minutosLimite };
  }
  return { tipo: "rodando", ultimaAtividadeEm: desde, avisoEm };
}
