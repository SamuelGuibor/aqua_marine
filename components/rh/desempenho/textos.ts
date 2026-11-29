// Textos e números prontos da tela RH · Desempenho (SCRUM-70 a 72), a partir do resultado de SCRUM-69. Puro: a vista
// só desenha. Os testes conferem aqui os textos dos critérios de aceite.
import type { CelulaMatriz } from "@/components/graficos/MatrizDiaSetor";
import { NOME_SETOR } from "@/components/base/RotuloSetor";
import {
  type CelulaDoDesempenho,
  ddmm,
  type Desempenho,
  type DiaDaSerie,
  type MetaDoMes,
  type MetasDoMes,
  type ParadaPorMotivo,
} from "@/lib/dominio/desempenho";
import { LIMITE_APROVACAO } from "@/lib/dominio/teste";
import type { SetorId } from "@/lib/dominio/tablets";
import { formatarDuracao, formatarMedida, formatarNumero, formatarPct, plural } from "@/lib/formatar";

/** Eficiência da Injetora abaixo deste % fica âmbar (decisão do card). */
export const LIMITE_EFICIENCIA = 95;

const num = (n: number | null | undefined, casas = 0) => (n === null || n === undefined ? "—" : formatarNumero(n, casas));

// ---------------------------------------------------------------------------
// Números do período
// ---------------------------------------------------------------------------

export type IdNumeroDesempenho = "placas" | "area" | "perdas" | "tempo" | "participacao";

export type NumeroDesempenho = {
  id: IdNumeroDesempenho;
  rotulo: string;
  valor: string;
  unidade?: string;
  nota: string;
  dica: string;
  /** Perdas em vermelho claro. */
  tom?: "perda";
  /** Minigráfico de linha (só Perdas, sem medida). */
  mini?: { pontos: number[]; tendencia: string };
};

/** "4,1% → 10,0%": perdas do primeiro e do último dia. */
export function tendenciaDePerdas(dias: readonly DiaDaSerie[]): string | null {
  const com = dias.filter((d) => d.perdasPct !== null);
  if (com.length < 2) return null;
  return `${formatarPct(com[0].perdasPct, 1)} → ${formatarPct(com.at(-1)!.perdasPct, 1)}`;
}

export function numerosDoTopo(d: Desempenho, medida: number | null): NumeroDesempenho[] {
  const m = medida === null ? null : d.porMedida.find((x) => x.medida === medida) ?? null;
  if (medida !== null) {
    return [
      {
        id: "placas",
        rotulo: "Placas boas",
        valor: num(m?.placasBoas ?? 0),
        nota: formatarMedida(medida),
        dica: "Placas montadas e embaladas nesta medida.",
      },
      { id: "area", rotulo: "Área", valor: num(m?.areaM2 ?? 0, 1), unidade: "m²", nota: "nesta medida", dica: "Área das placas desta medida." },
      {
        id: "perdas",
        rotulo: "Perdas",
        valor: formatarPct(m?.perdasPct ?? null, 1),
        nota: plural(m?.perdas ?? 0, "placa"),
        dica: "perdidas ÷ (boas + perdidas)",
        tom: "perda",
      },
      {
        id: "participacao",
        rotulo: "Participação",
        valor: formatarPct(m?.participacaoPct ?? null, 0),
        nota: `das ${plural(m?.totalBoas ?? 0, "placa")}`,
        dica: "Parte desta medida nas placas montadas e embaladas do período.",
      },
    ];
  }
  const n = d.numeros;
  const tendencia = tendenciaDePerdas(d.serie.dias);
  return [
    { id: "placas", rotulo: "Placas", valor: num(n.placas), nota: "3 setores somados", dica: "Injetadas + montadas + embaladas no período." },
    {
      id: "area",
      rotulo: "Área",
      valor: num(n.areaM2, 1),
      unidade: "m²",
      nota: n.m2PorPlaca === null ? "sem placas" : `${formatarNumero(n.m2PorPlaca, 2)} m² por placa`,
      dica: "Área das placas dos três setores no período.",
    },
    {
      id: "perdas",
      rotulo: "Perdas",
      valor: formatarPct(n.perdasPct, 2),
      nota: plural(n.perdas, "placa"),
      dica: "perdidas ÷ produzidas",
      tom: "perda",
      ...(tendencia ? { mini: { pontos: d.serie.dias.map((x) => x.perdasPct ?? 0), tendencia } } : {}),
    },
    {
      id: "tempo",
      rotulo: "Tempo produtivo",
      valor: formatarDuracao(n.produtivoMin),
      nota: `${formatarPct(n.produtivoPct, 1)} · ${formatarDuracao(n.paradoMin)} parado`,
      dica: "Soma do tempo produtivo dos setores no período.",
    },
  ];
}

// ---------------------------------------------------------------------------
// Metas do mês
// ---------------------------------------------------------------------------

export type CartaoMeta = {
  setorId: SetorId;
  nome: string;
  estado: "à frente" | "atrás";
  pct: string;
  feito: string;
  faz: string;
  precisa: string;
  fechaEm: string;
  bate: boolean;
  rotulo: string;
  rotuloBarra: string;
};

export function cartaoMeta(m: MetaDoMes, metas: MetasDoMes): CartaoMeta {
  const nome = NOME_SETOR[m.setorId];
  const estado = m.aFrente ? "à frente" : "atrás";
  const pct = formatarPct(m.pct, 0);
  const esperado = formatarPct(metas.esperadoPct === null ? null : Math.round(metas.esperadoPct), 0);
  const feito = `${num(m.feito)} / ${num(m.metaMes)}`;
  return {
    setorId: m.setorId,
    nome,
    estado,
    pct,
    feito,
    faz: num(m.fazDia),
    precisa: num(m.precisaDia),
    fechaEm: num(m.fechaEm),
    bate: m.aFrente,
    rotulo:
      `${nome}: ${num(m.feito)} de ${num(m.metaMes)}, ${pct} da meta do mês, ${estado}; esperado até ontem ${esperado}; ` +
      `faz ${num(m.fazDia)} por dia, precisa ${num(m.precisaDia)} por dia; fecha em ${num(m.fechaEm)}` +
      `${m.aFrente ? ", bate a meta" : ", abaixo da meta"}. Abrir metas.`,
    rotuloBarra: `${nome}: ${pct} feito, esperado ${esperado}, projeção ${formatarPct(m.projecaoPct === null ? null : Math.round(m.projecaoPct), 0)}.`,
  };
}

/** "5.670 por setor" (só com metas iguais) e "15 dias úteis restantes". */
export function legendaDasMetas(metas: MetasDoMes): string[] {
  return [
    ...(metas.metaIgual !== null ? [`${num(metas.metaIgual)} por setor`] : []),
    `${plural(metas.restantes, "dia útil", "dias úteis")} ${metas.restantes === 1 ? "restante" : "restantes"}`,
  ];
}

// ---------------------------------------------------------------------------
// Por dia
// ---------------------------------------------------------------------------

/** `4 de 5 dias na meta · média 627/dia`. */
export function leituraPadrao(d: Desempenho): string {
  const media = d.serie.media === null ? "—" : num(Math.round(d.serie.media));
  return `${d.serie.naMeta} de ${plural(d.serie.dias.length, "dia")} na meta · média ${media}/dia`;
}

/** `09/11 · 660 placas · 1.057,5 m² · ▲ 59%`. */
export function leituraDoDia(dia: DiaDaSerie): string {
  const variacao = dia.variacao === null ? "—" : `${dia.variacao >= 0 ? "▲" : "▼"} ${formatarNumero(Math.abs(dia.variacao))}%`;
  return `${ddmm(dia.dia)} · ${plural(dia.valor, "placa")} · ${formatarNumero(dia.areaM2, 1)} m² · ${variacao}`;
}

// ---------------------------------------------------------------------------
// Composição
// ---------------------------------------------------------------------------

export type LinhaComposicao = { id: string; nome: string; valor: number; texto: string; extra: string; tomExtra?: "perda"; rotulo: string };

export function linhasDeMedida(d: Desempenho): LinhaComposicao[] {
  return d.composicao.medidas.map((m) => {
    const nome = formatarMedida(m.medida, "curta");
    const extra = m.placas === 0 && m.perdas === 0 ? "sem produção" : `${num(m.perdas)} · ${formatarPct(m.taxa, 1)}`;
    return {
      id: String(m.medida),
      nome,
      valor: m.placas,
      texto: num(m.placas),
      extra,
      ...(m.placas || m.perdas ? { tomExtra: "perda" as const } : {}),
      rotulo:
        m.placas === 0 && m.perdas === 0
          ? `${nome}: sem produção`
          : `${nome}: ${plural(m.placas, "placa")}, ${plural(m.perdas, "perda")}, taxa de erro ${formatarPct(m.taxa, 1)}`,
    };
  });
}

export function linhasDeOperadora(d: Desempenho): LinhaComposicao[] {
  return d.composicao.operadoras.map((o) => ({
    id: o.nome,
    nome: o.nome,
    valor: o.montadas,
    texto: num(o.montadas),
    extra: formatarPct(o.pct, 0),
    rotulo: `${o.nome}: ${plural(o.montadas, "placa montada", "placas montadas")}, ${formatarPct(o.pct, 0)} da Montagem`,
  }));
}

const NOME_CURTO: Record<SetorId, string> = { inj: "Injetora", mon: "Montagem", tes: "Teste & Emb." };

export function linhasDeSetor(d: Desempenho): (LinhaComposicao & { setorId: SetorId })[] {
  return d.composicao.setores.map((s) => ({
    id: s.setorId,
    setorId: s.setorId,
    nome: NOME_CURTO[s.setorId],
    valor: s.valor,
    texto: num(s.valor),
    extra: `${formatarNumero(s.areaM2, 1)} m²`,
    rotulo: `${NOME_SETOR[s.setorId]}: ${plural(s.valor, "placa")}, ${formatarNumero(s.areaM2, 1)} m²`,
  }));
}

// ---------------------------------------------------------------------------
// Eficiência e tempo
// ---------------------------------------------------------------------------

export type ParteBloco = { valor: number; rotulo: string; texto: string; cor: CorParte };
export type CorParte = "boa" | "perda" | "acao" | "atencao" | "neutra" | "apoio" | `pausa:${string}`;

export type BlocoEficiencia = {
  id: "eficiencia" | "aprovacao" | "tempo" | "defeitos" | "pacote" | "paradas";
  rotulo: string;
  numero: string;
  /** "produtivo", "cabeçote", "média · padrão 10". */
  apoio?: string;
  tom: "boa" | "atencao" | "neutro";
  partes: ParteBloco[];
  descricao: string;
};

const TOM_PAUSA: Record<string, string> = {
  manutencao: "manutencao",
  falta_material: "material",
  troca_medida: "troca",
  energia_ar_agua: "energia",
  pessoas: "pessoas",
  outro: "outro",
  sem_motivo: "sem",
};

export const corDaParada = (p: ParadaPorMotivo): CorParte => (p.id === "outros" ? "neutra" : `pausa:${TOM_PAUSA[p.id] ?? "outro"}`);

const textoDaParada = (min: number) => formatarDuracao(min).replace(/min$/, " min");

export function blocosDeEficiencia(d: Desempenho): BlocoEficiencia[] {
  const e = d.eficiencia;
  const testadas = e.aprovadas + e.reprovadas;
  const defeitos = e.caninho + e.cabecote;
  const maiorDefeito = e.cabecote >= e.caninho ? "cabeçote" : "caninho";
  const pctDefeito = defeitos > 0 ? Math.round((Math.max(e.caninho, e.cabecote) / defeitos) * 100) : null;
  const maiorParada = e.paradas.find((p) => p.id !== "outros") ?? null;
  const totalPacotes = e.pacotes.reduce((s, p) => s + p.pacotes, 0);
  return [
    {
      id: "eficiencia",
      rotulo: "EFICIÊNCIA INJETORA",
      numero: formatarPct(e.eficienciaInj, 1),
      tom: e.eficienciaInj === null ? "neutro" : e.eficienciaInj < LIMITE_EFICIENCIA ? "atencao" : "boa",
      partes: [
        { valor: e.boasInj, rotulo: "boas", texto: formatarPct(e.eficienciaInj, 1), cor: "boa" },
        { valor: e.perdasInj, rotulo: "perdas", texto: formatarPct(e.eficienciaInj === null ? null : 100 - e.eficienciaInj, 1), cor: "perda" },
      ],
      descricao: `Eficiência da injetora: ${formatarPct(e.eficienciaInj, 1)} boas (${num(e.boasInj)}), ${num(e.perdasInj)} perdas`,
    },
    {
      id: "aprovacao",
      rotulo: "APROVAÇÃO NO TESTE",
      numero: formatarPct(e.aprovacao, 1),
      tom: e.aprovacao === null ? "neutro" : e.aprovacao < LIMITE_APROVACAO ? "atencao" : "boa",
      partes: [
        { valor: e.aprovadas, rotulo: "aprovadas", texto: formatarPct(e.aprovacao, 1), cor: "boa" },
        { valor: e.reprovadas, rotulo: "reprovadas", texto: formatarPct(e.aprovacao === null ? null : Math.round((100 - e.aprovacao) * 10) / 10, 1), cor: "perda" },
      ],
      descricao: `Aprovação no teste: ${formatarPct(e.aprovacao, 1)}, ${num(e.aprovadas)} aprovadas e ${num(e.reprovadas)} reprovadas de ${num(testadas)} testadas`,
    },
    {
      id: "tempo",
      rotulo: "TEMPO",
      numero: formatarDuracao(e.produtivoMin),
      apoio: "produtivo",
      tom: "neutro",
      partes: [
        { valor: e.produtivoMin, rotulo: "produtivo", texto: formatarPct(e.produtivoPct, 1), cor: "acao" },
        { valor: e.paradoMin, rotulo: "parado", texto: formatarDuracao(e.paradoMin), cor: "atencao" },
      ],
      descricao: `Tempo: ${formatarDuracao(e.produtivoMin)} produtivo (${formatarPct(e.produtivoPct, 1)}), ${formatarDuracao(e.paradoMin)} parado`,
    },
    {
      id: "defeitos",
      rotulo: "DEFEITOS DO TESTE",
      numero: formatarPct(pctDefeito, 0),
      apoio: defeitos ? maiorDefeito : undefined,
      tom: "neutro",
      partes: [
        { valor: e.caninho, rotulo: "caninho", texto: num(e.caninho), cor: "apoio" },
        { valor: e.cabecote, rotulo: "cabeçote", texto: num(e.cabecote), cor: "perda" },
      ],
      descricao: defeitos
        ? `Defeitos do teste: ${num(e.caninho)} de caninho e ${num(e.cabecote)} de cabeçote; ${formatarPct(pctDefeito, 0)} ${maiorDefeito}`
        : "Defeitos do teste: nenhum no período",
    },
    {
      id: "pacote",
      rotulo: "PLACAS POR PACOTE",
      numero: num(e.placasPorPacote, 1).replace(/^(\d+)$/, "$1,0"),
      apoio: "média · padrão 10",
      tom: "neutro",
      partes: e.pacotes.map((p, i) => ({
        valor: p.pacotes,
        rotulo: `com ${p.placasPorPacote}`,
        texto: num(p.pacotes),
        cor: i === 0 ? ("acao" as const) : ("atencao" as const),
      })),
      descricao: totalPacotes
        ? `Placas por pacote: média ${num(e.placasPorPacote, 1)}; ${e.pacotes.map((p) => `${plural(p.pacotes, "pacote")} com ${p.placasPorPacote}`).join(", ")}`
        : "Placas por pacote: nenhum pacote no período",
    },
    {
      id: "paradas",
      rotulo: "PARADAS POR MOTIVO",
      numero: maiorParada ? textoDaParada(maiorParada.minutos) : "—",
      apoio: maiorParada ? maiorParada.nome.toLowerCase() : undefined,
      tom: "neutro",
      partes: e.paradas.map((p) => ({ valor: p.minutos, rotulo: p.nome.toLowerCase(), texto: textoDaParada(p.minutos), cor: corDaParada(p) })),
      descricao: e.paradas.length
        ? `Paradas por motivo: ${e.paradas.map((p) => `${p.nome.toLowerCase()} ${textoDaParada(p.minutos)}`).join(", ")}; total ${formatarDuracao(e.paradoMin)}`
        : "Paradas por motivo: nenhuma parada no período",
    },
  ];
}

// ---------------------------------------------------------------------------
// Registros (matriz)
// ---------------------------------------------------------------------------

export function celulaDaMatriz(c: CelulaDoDesempenho | undefined): CelulaMatriz | null {
  if (!c) return null;
  return { valor: c.valor, pctMeta: c.pctMeta, origem: c.origem };
}

/** A célula casa com o filtro? (medida: o registro tem a medida; origem: tem a etiqueta). Sem dados nunca casa. */
export function celulaCasa(c: CelulaDoDesempenho | undefined, f: { medida: number | null; origem: string | null }): boolean {
  if (f.medida === null && f.origem === null) return true;
  if (!c) return false;
  if (f.medida !== null && !c.medidas.includes(f.medida)) return false;
  if (f.origem !== null && !c.origens.includes(f.origem)) return false;
  return true;
}
