// Regras puras do estoque de pacotes (SCRUM-58; síntese de dados §2.9). Sem banco, sem `next/*`, sem relógio.
// O razão (`estoque_movimento`) guarda o efeito de cada movimento no físico (`pacotes`, `placas`) e no reservado;
// daqui saem o saldo da medida, a situação, a distribuição automática do disponível entre as OP e os pacotes por dia.
// A escrita (trava, insert) fica em `estoque-escrita.ts`.

/** Placas por pacote quando a medida não tem estoque para tirar a média (padrão da Embalagem). */
export const PLACAS_POR_PACOTE_PADRAO = 10;

export type SituacaoEstoque = "ok" | "abaixo_do_minimo" | "sem_dados";

export type Saldo = {
  /** Σ `pacotes` do razão. */
  fisico: number;
  /** Σ `reservado` do razão. */
  reservado: number;
  /** físico − reservado. */
  disponivel: number;
  /** Σ `placas` do razão (soma real das placas de cada pacote). */
  placas: number;
};

/** Saldo a partir das somas do razão da medida. */
export function saldo(somas: { pacotes: number; reservado: number; placas: number }): Saldo {
  return {
    fisico: somas.pacotes,
    reservado: somas.reservado,
    disponivel: somas.pacotes - somas.reservado,
    placas: somas.placas,
  };
}

/**
 * `sem_dados` quando a medida nunca teve movimento; `abaixo_do_minimo` quando o disponível é menor que o mínimo
 * (mínimo nulo = sem mínimo); senão `ok`.
 */
export function situacaoDoEstoque(e: { movimentos: number; disponivel: number; minimo: number | null }): SituacaoEstoque {
  if (e.movimentos === 0) return "sem_dados";
  if (e.minimo !== null && e.disponivel < e.minimo) return "abaixo_do_minimo";
  return "ok";
}

/** Média real de placas por pacote do físico da medida; sem físico, o padrão (10). */
export function placasPorPacote(s: Pick<Saldo, "fisico" | "placas">): number {
  return s.fisico > 0 && s.placas > 0 ? s.placas / s.fisico : PLACAS_POR_PACOTE_PADRAO;
}

/** Placas correspondentes a `pacotes` pela média da medida, arredondadas. */
export function placasDe(pacotes: number, s: Pick<Saldo, "fisico" | "placas">): number {
  return Math.round(pacotes * placasPorPacote(s));
}

// ---------------------------------------------------------------------------
// Reserva automática
// ---------------------------------------------------------------------------

/** O que a distribuição precisa de cada OP não cancelada da medida. */
export type OPParaReserva = {
  id: string;
  numero: number;
  /** `AAAA-MM-DD` ou nulo (vai para o fim). */
  dataEntrega: string | null;
  pedidos: number;
  reservados: number;
  expedidos: number;
};

/** Ordem da reserva: data de entrega mais próxima primeiro (sem data no fim), depois o número. */
export function ordemDeReserva<T extends Pick<OPParaReserva, "numero" | "dataEntrega">>(a: T, b: T): number {
  if (a.dataEntrega !== b.dataEntrega) {
    if (a.dataEntrega === null) return 1;
    if (b.dataEntrega === null) return -1;
    return a.dataEntrega < b.dataEntrega ? -1 : 1;
  }
  return a.numero - b.numero;
}

/** Quanto a OP ainda pode receber: pedidos − (reservados + expedidos), nunca negativo. */
export const faltaDaOP = (op: Pick<OPParaReserva, "pedidos" | "reservados" | "expedidos">) =>
  Math.max(0, op.pedidos - op.reservados - op.expedidos);

/**
 * Distribui o disponível da medida entre as OP (SCRUM-58 "Reserva"). Disponível positivo enche a falta de cada
 * OP na ordem de reserva; negativo (o físico caiu abaixo do reservado) libera da última OP para a primeira.
 * Reservas já feitas não migram de uma OP para outra. Devolve só as OP que mudam: `+n` reserva, `−n` libera.
 */
export function distribuirDisponivel(
  disponivel: number,
  ops: readonly OPParaReserva[],
): { opId: string; delta: number }[] {
  const ordenadas = [...ops].sort(ordemDeReserva);
  const saida: { opId: string; delta: number }[] = [];
  if (disponivel > 0) {
    let sobra = disponivel;
    for (const op of ordenadas) {
      if (sobra <= 0) break;
      const n = Math.min(sobra, faltaDaOP(op));
      if (n > 0) {
        saida.push({ opId: op.id, delta: n });
        sobra -= n;
      }
    }
  } else if (disponivel < 0) {
    let falta = -disponivel;
    for (const op of ordenadas.reverse()) {
      if (falta <= 0) break;
      const n = Math.min(falta, op.reservados);
      if (n > 0) {
        saida.push({ opId: op.id, delta: -n });
        falta -= n;
      }
    }
  }
  return saida;
}

// ---------------------------------------------------------------------------
// Pacotes por dia
// ---------------------------------------------------------------------------

export type PacotesDoDia = { dia: string; pacotes: number };

export type PacotesPorDia = {
  /** Os dias com embalagem antes de hoje (até 5, do mais antigo ao mais novo) e hoje no fim. */
  dias: (PacotesDoDia & { hoje: boolean })[];
  /** Σ dos dias anteriores ("144 em 7 dias"). */
  total: number;
  /** total ÷ dias com embalagem (hoje não conta); `null` sem nenhum dia. */
  media: number | null;
  hoje: number;
  /** hoje ÷ média × 100; `null` sem média. */
  pctHoje: number | null;
};

/**
 * Pacotes por dia (SCRUM-58 decisão): os 5 últimos dias com embalagem (entrada líquida > 0) antes de hoje, mais
 * hoje. A média ignora os dias sem embalagem e não conta hoje.
 */
export function pacotesPorDia(entradas: readonly PacotesDoDia[], hoje: string, janela = 5): PacotesPorDia {
  const porDia = new Map<string, number>();
  for (const e of entradas) porDia.set(e.dia, (porDia.get(e.dia) ?? 0) + e.pacotes);
  const anteriores = [...porDia.entries()]
    .filter(([dia, n]) => dia < hoje && n > 0)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .slice(-janela)
    .map(([dia, pacotes]) => ({ dia, pacotes, hoje: false }));
  const deHoje = Math.max(0, porDia.get(hoje) ?? 0);
  const total = anteriores.reduce((s, d) => s + d.pacotes, 0);
  const media = anteriores.length ? total / anteriores.length : null;
  return {
    dias: [...anteriores, { dia: hoje, pacotes: deHoje, hoje: true }],
    total,
    media,
    hoje: deHoje,
    pctHoje: media ? (deHoje / media) * 100 : null,
  };
}
