// Contas da tela RH · Pedidos e estoque (SCRUM-74, 75, 76): o que cada bloco mostra a partir de `pedidosEEstoque()`
// e do filtro de medida, da busca e da aba (aplicados no aparelho). Puro: sem React, sem banco.
import type { DiaBarras, LinhaReferencia } from "@/components/graficos/BarrasPorDia";
import type { NivelMedida } from "@/components/graficos/ColunaNivel";
import type { EtapaPedido } from "@/components/graficos/EtapasPedido";
import type { MedidaDoEstoque, Movimentacao, OPDoPedido, PedidosEEstoque, TipoMovimentacao } from "@/lib/consultas/pedidos";
import { pacotesPorDia } from "@/lib/dominio/estoque";
import { atendidosDaOP, opCasaComBusca } from "@/lib/dominio/ordens";
import { formatarArea, formatarDataCompleta, formatarHora, formatarMedida, formatarNumero, plural } from "@/lib/formatar";

/** Metros da medida filtrada; `null` = Todas. */
export type FiltroMedida = number | null;

export type DadosDaTela = Pick<
  PedidosEEstoque,
  "dia" | "medidas" | "entradasPorDia" | "ultimaEntradaHoje" | "ops" | "contagens" | "movimentacoes" | "ultimoDadoEm"
>;

/** `?medida=3` → 3, se for uma medida ativa. */
export function lerFiltro(valor: string | null | undefined, medidas: readonly Pick<MedidaDoEstoque, "comprimentoM">[]): FiltroMedida {
  if (!valor) return null;
  const metros = Number(valor.replace(",", "."));
  return medidas.some((m) => m.comprimentoM === metros) ? metros : null;
}

export function medidaDoFiltro(dados: Pick<DadosDaTela, "medidas">, filtro: FiltroMedida): MedidaDoEstoque | null {
  return filtro === null ? null : (dados.medidas.find((m) => m.comprimentoM === filtro) ?? null);
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeDoMes = (dia: string) => MESES[Number(dia.slice(5, 7)) - 1] ?? "";

// ---------------------------------------------------------------------------
// Números do topo (SCRUM-74)
// ---------------------------------------------------------------------------

export type IdNumeroPedidos = "disponivel" | "reservado" | "hoje" | "expedido";

export type NumeroDoTopo = {
  id: IdNumeroPedidos;
  rotulo: string;
  valor: string;
  unidade: string;
  nota: string;
  dica: string;
  /** % da barra lilás (Pacotes hoje); `null` = sem barra. */
  barra: number | null;
};

/** Pacotes de hoje (por medida ou total) e a média dos dias com embalagem. */
export function pacotesDeHoje(dados: DadosDaTela, filtro: FiltroMedida) {
  const m = medidaDoFiltro(dados, filtro);
  const entradas = m ? dados.entradasPorDia.filter((e) => e.medidaId === m.id) : dados.entradasPorDia;
  const p = pacotesPorDia(entradas, dados.dia);
  const ultimas = dados.ultimaEntradaHoje.filter((u) => !m || u.medidaId === m.id).map((u) => u.em).sort();
  return { ...p, ultimaEm: ultimas.at(-1) ?? null };
}

export function numerosDoTopo(dados: DadosDaTela, filtro: FiltroMedida): NumeroDoTopo[] {
  const m = medidaDoFiltro(dados, filtro);
  const lista = m ? [m] : dados.medidas;
  const curta = m ? formatarMedida(m.comprimentoM, "curta") : null;
  const semDados = m !== null && m.movimentos === 0;
  const disponivel = lista.reduce((s, x) => s + x.disponivel, 0);
  const placas = lista.reduce((s, x) => s + x.placasDisponiveis, 0);
  const reservado = lista.reduce((s, x) => s + x.reservado, 0);
  const expedido = lista.reduce((s, x) => s + x.expedidoNoMes, 0);
  const opsComReserva = dados.ops.filter((o) => o.reservados > 0 && (!m || o.medidaId === m.id)).length;
  const opsAbertas = dados.contagens.aberta + dados.contagens.em_producao;
  const hoje = pacotesDeHoje(dados, filtro);
  const ate = hoje.ultimaEm ? formatarHora(hoje.ultimaEm) : null;

  let notaHoje: string;
  if (m && hoje.hoje === 0) notaHoje = `sem ${curta} hoje`;
  else if (hoje.pctHoje !== null) notaHoje = `${formatarNumero(hoje.pctHoje)}% da média${ate ? ` · até ${ate}` : ""}`;
  else notaHoje = ate ? `até ${ate}` : "nenhum pacote hoje";

  return [
    {
      id: "disponivel",
      rotulo: "Disponível",
      valor: semDados ? "—" : formatarNumero(disponivel),
      unidade: "pacotes",
      nota: semDados ? `${curta} · sem dados` : `${curta ?? "todas"} · ${plural(placas, "placa")}`,
      dica:
        "Entra quando a Embalagem finaliza um pacote (10 placas por padrão; o operador ajusta quando sai com outra quantidade). Sai quando uma OP é expedida. Disponível = estoque − reservado.",
      barra: null,
    },
    {
      id: "reservado",
      rotulo: "Reservado",
      valor: formatarNumero(reservado),
      unidade: "pacotes",
      nota:
        reservado > 0 ? `para ${plural(opsComReserva, "OP", "OP")}` : opsAbertas === 0 ? "nenhuma OP aberta" : "nada separado ainda",
      dica: "Pacotes separados para OP ainda não expedidas.",
      barra: null,
    },
    {
      id: "hoje",
      rotulo: "Pacotes hoje",
      valor: formatarNumero(hoje.hoje),
      unidade: "pacotes",
      nota: notaHoje,
      dica:
        hoje.media === null
          ? "Pacotes finalizados hoje. A média aparece depois do primeiro dia com embalagem."
          : `Pacotes finalizados hoje${ate ? ` até ${ate}` : ""}, contra a média de ${formatarNumero(hoje.media, 1)} por dia.`,
      barra: hoje.hoje > 0 && hoje.pctHoje !== null ? Math.min(100, hoje.pctHoje) : null,
    },
    {
      id: "expedido",
      rotulo: "Expedido no mês",
      valor: formatarNumero(expedido),
      unidade: "pacotes",
      nota: expedido > 0 ? `saídas em ${nomeDoMes(dados.dia)}` : "nenhuma saída registrada",
      dica: `Pacotes que saíram com OP expedidas em ${nomeDoMes(dados.dia)}.`,
      barra: null,
    },
  ];
}

// ---------------------------------------------------------------------------
// Estoque por medida (SCRUM-74)
// ---------------------------------------------------------------------------

export function niveisDoEstoque(dados: Pick<DadosDaTela, "medidas">): NivelMedida[] {
  return dados.medidas.map((m) => {
    const nome = formatarMedida(m.comprimentoM, "curta");
    const apoio = formatarArea(m.areaM2);
    const situacao = m.situacao === "ok" ? "ok" : m.situacao === "abaixo_do_minimo" ? "baixa" : "sem-dados";
    const texto = m.situacao === "ok" ? "OK" : m.situacao === "abaixo_do_minimo" ? "abaixo do mínimo" : "sem dados";
    const partes = [
      `${formatarNumero(m.disponivel)} disponíveis`,
      m.reservado ? `${formatarNumero(m.reservado)} reservados` : null,
      m.minimo !== null ? `mínimo ${formatarNumero(m.minimo)}` : null,
      `situação ${texto}`,
    ].filter(Boolean);
    return {
      id: String(m.comprimentoM),
      nome,
      apoio,
      valor: m.movimentos === 0 ? null : Math.max(0, m.fisico),
      numero: m.movimentos === 0 ? null : m.disponivel,
      reservado: m.reservado,
      minimo: m.minimo,
      situacao,
      textoSituacao: texto,
      rotulo: m.movimentos === 0 ? `${nome} · ${apoio}: sem dados` : `${nome} · ${apoio}: ${partes.join(", ")}`,
    } satisfies NivelMedida;
  });
}

// ---------------------------------------------------------------------------
// Pacotes por dia (SCRUM-74; sempre o total)
// ---------------------------------------------------------------------------

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const semanaDe = (dia: string) => SEMANA[new Date(`${dia}T12:00:00Z`).getUTCDay()];
const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export function graficoPorDia(dados: DadosDaTela): { dias: DiaBarras[]; linhas: LinhaReferencia[]; nota: string; total: number } {
  const p = pacotesPorDia(dados.entradasPorDia, dados.dia);
  const anteriores = p.dias.filter((d) => !d.hoje);
  const janela = anteriores.length ? diasEntre(anteriores[0].dia, anteriores.at(-1)!.dia) + 1 : 0;
  return {
    dias: p.dias.map((d) => ({
      id: d.dia,
      dia: ddmm(d.dia),
      semana: d.hoje ? "hoje" : semanaDe(d.dia),
      valor: d.pacotes,
      hoje: d.hoje,
    })),
    linhas: p.media === null ? [] : [{ tipo: "media", valor: p.media, texto: `média ${formatarNumero(p.media, 1)}` }],
    nota: anteriores.length ? `${formatarNumero(p.total)} em ${plural(janela, "dia")}` : "sem embalagem nos últimos dias",
    total: p.total,
  };
}

// ---------------------------------------------------------------------------
// Ordens de produção (SCRUM-75)
// ---------------------------------------------------------------------------

/** Estado na tela: "entregue" é a concluída com todos os pacotes expedidos (no banco continua "concluida"). */
export type EstadoVisivel = OPDoPedido["estado"] | "entregue";
export type AbaOP = EstadoVisivel | "todas";

export const ESTADOS_OP: readonly EstadoVisivel[] = ["aberta", "em_producao", "concluida", "entregue"];

export function estadoVisivel(op: Pick<OPDoPedido, "estado" | "expedidos" | "pedidos">): EstadoVisivel {
  return op.estado === "concluida" && op.expedidos >= op.pedidos ? "entregue" : op.estado;
}

/** Concluídas e entregues: as duas colunas de fim, que mostram as mais recentes antes do "Ver todas". */
export const ESTADOS_FINAIS: readonly EstadoVisivel[] = ["concluida", "entregue"];

export const TITULO_ESTADO: Record<EstadoVisivel, string> = {
  aberta: "Abertas",
  em_producao: "Em produção",
  concluida: "Concluídas",
  entregue: "Entregues",
};
export const CHIP_ESTADO: Record<EstadoVisivel, string> = { aberta: "Aberta", em_producao: "Em produção", concluida: "Concluída", entregue: "Entregue" };
export const VAZIO_ESTADO: Record<AbaOP, string> = {
  aberta: "nenhuma OP aberta",
  em_producao: "nenhuma em produção",
  concluida: "nenhuma concluída",
  entregue: "nenhuma entregue",
  todas: "nenhuma OP",
};

/** Concluídas visíveis antes do "Ver todas". */
export const CONCLUIDAS_VISIVEIS = 20;

/** Entrega mais próxima primeiro; sem data no fim; empate pelo número. */
export function ordemDosCards(a: OPDoPedido, b: OPDoPedido): number {
  if (a.dataEntrega !== b.dataEntrega) {
    if (a.dataEntrega === null) return 1;
    if (b.dataEntrega === null) return -1;
    return a.dataEntrega < b.dataEntrega ? -1 : 1;
  }
  return a.numero - b.numero;
}

/** As OP que passam na busca e no filtro de medida, por estado (concluídas: as mais recentes primeiro). */
export function opsPorEstado(
  dados: Pick<DadosDaTela, "ops" | "medidas">,
  { busca, filtro }: { busca: string; filtro: FiltroMedida },
): Record<EstadoVisivel, OPDoPedido[]> {
  const m = medidaDoFiltro(dados, filtro);
  const passam = dados.ops.filter((o) => (!m || o.medidaId === m.id) && opCasaComBusca(o, busca));
  const de = (e: EstadoVisivel) => passam.filter((o) => estadoVisivel(o) === e);
  const recentes = (e: EstadoVisivel) =>
    de(e)
      .sort((a, b) => (a.criadaEm < b.criadaEm ? 1 : -1))
      .slice(0, 200)
      .sort(ordemDosCards);
  return {
    aberta: de("aberta").sort(ordemDosCards),
    em_producao: de("em_producao").sort(ordemDosCards),
    concluida: recentes("concluida"),
    entregue: recentes("entregue"),
  };
}

/** A OP da URL (`?op=OP-00015`). */
export function opDoCodigo(dados: Pick<DadosDaTela, "ops">, codigo: string | null): OPDoPedido | null {
  if (!codigo) return null;
  return dados.ops.find((o) => o.codigo === codigo.toUpperCase()) ?? null;
}

export function medidaDaOP(dados: Pick<DadosDaTela, "medidas">, op: Pick<OPDoPedido, "medidaId">): MedidaDoEstoque | null {
  return dados.medidas.find((m) => m.id === op.medidaId) ?? null;
}

/** As 4 etapas da OP aberta: Criada, Estoque reservado, Pacotes atendidos, Expedição. */
export function etapasDaOP(op: OPDoPedido): EtapaPedido[] {
  const atendidos = atendidosDaOP(op);
  return [
    { nome: "Criada", texto: formatarDataCompleta(op.criadaEm), estado: "feita" },
    {
      nome: "Estoque reservado",
      texto: atendidos > 0 ? "separado para esta OP" : "nada separado ainda",
      estado: atendidos > 0 ? "feita" : "pendente",
    },
    {
      nome: "Pacotes atendidos",
      texto: `${formatarNumero(atendidos)} de ${formatarNumero(op.pedidos)}`,
      estado: atendidos >= op.pedidos ? "cumprida" : atendidos > 0 ? "feita" : "pendente",
    },
    {
      nome: "Expedição",
      texto: op.expedidaEm
        ? `${formatarDataCompleta(op.expedidaEm)} · ${plural(op.expedidos, "pacote")}${op.expedidos < op.pedidos ? ` de ${formatarNumero(op.pedidos)}` : ""}`
        : "não registrada",
      estado: op.expedidos >= op.pedidos ? "cumprida" : op.expedidos > 0 ? "feita" : "pendente",
    },
  ];
}

// ---------------------------------------------------------------------------
// Movimentações (SCRUM-76)
// ---------------------------------------------------------------------------

export const MOVIMENTACOES_VISIVEIS = 5;

export const TEXTO_DO_TIPO: Record<TipoMovimentacao, string> = {
  entrada: "Entrada",
  reserva: "Reserva",
  expedicao: "Expedição",
  ajuste: "Ajuste",
};

export type LinhaMovimentacao = Movimentacao & {
  quando: string;
  textoTipo: string;
  /** "3 m · 1,5 m²" (uma medida) ou "2, 3 e 4 m". */
  medidas: string;
  quantidade: string;
  positiva: boolean;
  esmaecida: boolean;
};

const lista = (itens: string[]) =>
  itens.length <= 1 ? (itens[0] ?? "") : `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`;

export function linhasDeMovimentacao(dados: Pick<DadosDaTela, "movimentacoes" | "medidas">, filtro: FiltroMedida): LinhaMovimentacao[] {
  const m = medidaDoFiltro(dados, filtro);
  const metros = (id: number) => dados.medidas.find((x) => x.id === id)?.comprimentoM ?? null;
  return dados.movimentacoes.map((mv) => {
    const ms = mv.medidaIds.map(metros).filter((x): x is number => x !== null);
    const medidas =
      ms.length === 1 ? formatarMedida(ms[0], "longa") : ms.length > 1 ? `${lista(ms.map((x) => formatarNumero(x, 1)))} m` : "";
    const quando = mv.soDia ? ddmm(mv.dia) : `${ddmm(mv.dia)} ${formatarHora(mv.em)}`;
    const sinal = mv.tipo === "reserva" ? (mv.pacotes < 0 ? "−" : "") : mv.pacotes > 0 ? "+" : mv.pacotes < 0 ? "−" : "";
    return {
      ...mv,
      quando,
      textoTipo: TEXTO_DO_TIPO[mv.tipo],
      medidas,
      quantidade: `${sinal}${formatarNumero(Math.abs(mv.pacotes))}`,
      positiva: mv.tipo !== "reserva" && mv.pacotes > 0,
      esmaecida: m !== null && !mv.medidaIds.includes(m.id),
    };
  });
}

/** "ter 10/11 · 09:45": dia e hora do último dado (ou da leitura, sem nenhum movimento). */
export function chipDoUltimoDado(dados: Pick<DadosDaTela, "ultimoDadoEm" | "dia">): string {
  if (!dados.ultimoDadoEm) return `${semanaDe(dados.dia)} ${ddmm(dados.dia)} · sem movimento`;
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(dados.ultimoDadoEm),
  );
  return `${semanaDe(dia)} ${ddmm(dia)} · ${formatarHora(dados.ultimoDadoEm)}`;
}
