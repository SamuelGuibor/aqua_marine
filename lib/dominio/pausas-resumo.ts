// Resumo das pausas de um período (SCRUM-77; síntese §2.7 `resumoPausas`): a conta única do "tempo parado".
// RH · Pausas e o Desempenho (SCRUM-70/72) somam daqui, para o mesmo período dar o mesmo número.
// Pura (sem banco, `next/*` ou relógio próprio): recebe as pausas e o "agora".
//
// Regras: cada pausa conta os minutos arredondados de `fim − início` (em andamento até `agora`, no máximo o fim
// do dia dela). Refeição (planejada) fica à parte; "Sem motivo" (sem categoria) entra no tempo parado. Os totais
// somam os minutos de cada pausa: a soma das categorias é igual ao tempo parado.

/** Chave de "Sem motivo" (pausa sem categoria) nas contas por categoria. */
export const CHAVE_SEM_MOTIVO = "sem";

export type PausaParaResumo = {
  dia: string;
  /** ISO. */
  inicio: string;
  /** ISO; `null` = em andamento. */
  fim: string | null;
  /** `null` = "Sem motivo". */
  categoriaId: string | null;
  planejada: boolean;
  /** O tablet avisou (`aviso_em` preenchido). */
  avisoEm: string | null;
};

export type TotalCategoria = { minutos: number; paradas: number };

export type ResumoPausas = {
  /** Σ minutos das não planejadas, inclusive as "Sem motivo". */
  tempoParadoMin: number;
  /** Quantidade de não planejadas. */
  paradas: number;
  refeicaoMin: number;
  refeicoes: number;
  /** Pausas com `aviso_em` + dispensas ("Não parou"). */
  avisos: number;
  /** Pausas com `aviso_em` ainda sem categoria. */
  semResposta: number;
  /** Por `categoria_id` (não planejadas) e `"sem"`. */
  porCategoria: Readonly<Record<string, TotalCategoria>>;
  /** Categoria (fora "Sem motivo") com mais minutos; `null` sem parada com motivo. Empate: a primeira da `ordem`. */
  maiorCausa: { categoriaId: string; minutos: number; pctDoParado: number } | null;
};

/** 24:00 do dia em São Paulo (a fábrica não tem horário de verão). */
const fimDoDia = (dia: string) => new Date(`${dia}T00:00:00-03:00`).getTime() + 86_400_000;

/** Minutos da pausa: `fim − início` arredondado; em andamento até `agora` (no máximo o fim do dia dela). */
export function minutosDaPausa(p: Pick<PausaParaResumo, "dia" | "inicio" | "fim">, agora: Date): number {
  const ini = new Date(p.inicio).getTime();
  const fim = p.fim ? new Date(p.fim).getTime() : Math.min(agora.getTime(), fimDoDia(p.dia));
  return Math.max(0, Math.round((fim - ini) / 60_000));
}

/**
 * Resumo do período. `dispensas` = quantos "Não parou" no mesmo recorte. `ordem` = ids das categorias na ordem do
 * tablet (desempate da maior causa).
 */
export function resumoPausas(
  pausas: readonly PausaParaResumo[],
  { agora, dispensas = 0, ordem = [] }: { agora: Date; dispensas?: number; ordem?: readonly string[] },
): ResumoPausas {
  const porCategoria: Record<string, TotalCategoria> = {};
  let tempoParadoMin = 0;
  let paradas = 0;
  let refeicaoMin = 0;
  let refeicoes = 0;
  let avisos = dispensas;
  let semResposta = 0;

  for (const p of pausas) {
    const min = minutosDaPausa(p, agora);
    if (p.avisoEm) {
      avisos++;
      if (!p.categoriaId) semResposta++;
    }
    if (p.planejada) {
      refeicaoMin += min;
      refeicoes++;
      continue;
    }
    tempoParadoMin += min;
    paradas++;
    const chave = p.categoriaId ?? CHAVE_SEM_MOTIVO;
    const t = (porCategoria[chave] ??= { minutos: 0, paradas: 0 });
    t.minutos += min;
    t.paradas++;
  }

  const posicao = (id: string) => {
    const i = ordem.indexOf(id);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const candidatas = Object.entries(porCategoria)
    .filter(([id, t]) => id !== CHAVE_SEM_MOTIVO && t.minutos > 0)
    .toSorted(([a, x], [b, y]) => y.minutos - x.minutos || posicao(a) - posicao(b));
  const [primeira] = candidatas;
  const maiorCausa = primeira
    ? {
        categoriaId: primeira[0],
        minutos: primeira[1].minutos,
        pctDoParado: tempoParadoMin > 0 ? Math.round((primeira[1].minutos / tempoParadoMin) * 100) : 0,
      }
    : null;

  return { tempoParadoMin, paradas, refeicaoMin, refeicoes, avisos, semResposta, porCategoria, maiorCausa };
}

/** "43 min" abaixo de 60, "1h26" a partir de 60 (RH · Pausas). */
export function formatarTempoParado(minutos: number): string {
  const total = Math.max(0, Math.round(minutos));
  if (total < 60) return `${total} min`;
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")}`;
}
