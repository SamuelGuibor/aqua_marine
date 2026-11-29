// Contas da tela RH · Agora (SCRUM-67 e SCRUM-68), a partir do `AgoraRH` (`/api/agora?detalhe=rh`). Puras: sem
// React, sem rede, sem relógio próprio (quem chama passa a hora do servidor estimada agora). O filtro de medida é
// aplicado aqui, no aparelho, sobre as linhas do dia já quebradas por tipo e medida (nota técnica do SCRUM-67).
// As regras vêm de lib/dominio (metas, injetora, teste, pausas, producao).
import type { ResumoSetor } from "@/lib/consultas/agora";
import type { AgoraRH, DetalheAgora, LinhaDoAgora } from "@/lib/consultas/agora-rh";
import { type ContagemInjetora, eficiencia, perdas } from "@/lib/dominio/injetora";
import { pctMeta } from "@/lib/dominio/metas";
import { textoDaPausa } from "@/lib/dominio/pausas";
import { TIPOS_QUE_CONTAM, type TipoRegistro } from "@/lib/dominio/producao";
import type { SetorId } from "@/lib/dominio/tablets";
import { aprovacao, testadas as contaTestadas } from "@/lib/dominio/teste";
import { formatarMedida, formatarNumero, formatarPct } from "@/lib/formatar";

// ---------------------------------------------------------------------------
// Filtro de medida
// ---------------------------------------------------------------------------

/** Medida filtrada, em metros (2, 3, 4, 5); `null` = Todas. Vai para a URL como `?medida=2`. */
export type FiltroMedida = number | null;

/** `?medida=` da URL → filtro, se a medida existir no cadastro; senão Todas. */
export function lerFiltroMedida(valor: string | null | undefined, detalhe: Pick<DetalheAgora, "medidas"> | null): FiltroMedida {
  if (!valor) return null;
  const metros = Number(valor.replace(",", "."));
  if (!Number.isFinite(metros)) return null;
  if (detalhe && !detalhe.medidas.some((m) => m.comprimentoM === metros)) return null;
  return metros;
}

/** As opções do filtro: Todas e cada medida ativa ("3 m", título "3 m · 1,5 m²"). */
export function opcoesDeMedida(detalhe: Pick<DetalheAgora, "medidas">): { valor: FiltroMedida; texto: string; longo: string }[] {
  return [
    { valor: null, texto: "Todas", longo: "Todas as medidas" },
    ...detalhe.medidas.map((m) => ({
      valor: m.comprimentoM,
      texto: formatarMedida(m.comprimentoM, "curta"),
      longo: formatarMedida(m.comprimentoM, "longa"),
    })),
  ];
}

/** Ids das medidas que passam no filtro (`null` = todas). */
export function idsDoFiltro(detalhe: DetalheAgora, filtro: FiltroMedida): Set<number> | null {
  if (filtro === null) return null;
  return new Set(detalhe.medidas.filter((m) => m.comprimentoM === filtro).map((m) => m.id));
}

export const passa = (ids: Set<number> | null, medidaId: number | null) => ids === null || (medidaId !== null && ids.has(medidaId));

// ---------------------------------------------------------------------------
// Somas por tipo
// ---------------------------------------------------------------------------

type Soma = { quantidade: number; placas: number; ciclos: number };
export type SomaPorTipo = Partial<Record<TipoRegistro, Soma>>;

function somar(linhas: readonly LinhaDoAgora[]): SomaPorTipo {
  const s: SomaPorTipo = {};
  for (const l of linhas) {
    const t = (s[l.tipo] ??= { quantidade: 0, placas: 0, ciclos: 0 });
    t.quantidade += l.quantidade;
    t.placas += l.placas;
    t.ciclos += l.ciclos;
  }
  return s;
}

export const q = (s: SomaPorTipo, t: TipoRegistro) => s[t]?.quantidade ?? 0;
const pl = (s: SomaPorTipo, t: TipoRegistro) => s[t]?.placas ?? 0;

/** Contagem da Injetora: boas em placas (uma placa por toque boa), perdas e vazios em toques (lib/dominio/injetora). */
export function contagemInjetora(s: SomaPorTipo): ContagemInjetora {
  return {
    inj_boa2: pl(s, "inj_boa2"),
    inj_boa1: pl(s, "inj_boa1"),
    inj_vazio: q(s, "inj_vazio"),
    inj_perda_cab_meio: q(s, "inj_perda_cab_meio"),
    inj_perda_cab_total: q(s, "inj_perda_cab_total"),
    inj_perda_can_meio: q(s, "inj_perda_can_meio"),
    inj_perda_can_total: q(s, "inj_perda_can_total"),
  };
}

/** Números do dia de um setor, já filtrados pela medida. */
export type NumerosDoSetor = {
  /** Placas que contam (boas, montadas, embaladas). */
  valor: number;
  /** Placas que contam por medida (só as com produção), na ordem do cadastro. */
  porMedida: { metros: number; placas: number }[];
  /** m² das placas que contam. */
  area: number;
  /** O setor não tem nenhuma linha hoje (com ou sem filtro). */
  semProducao: boolean;
  soma: SomaPorTipo;
};

export function numerosDoSetor(setorId: SetorId, dados: AgoraRH, ids: Set<number> | null): NumerosDoSetor {
  const todas = dados.detalhe.linhas[setorId];
  const linhas = todas.filter((l) => passa(ids, l.medidaId));
  const contam = TIPOS_QUE_CONTAM[setorId];
  const somaDe = (medidaId: number) =>
    linhas.filter((l) => l.medidaId === medidaId && contam.includes(l.tipo)).reduce((n, l) => n + l.placas, 0);
  const porMedida = dados.detalhe.medidas
    .map((m) => ({ metros: m.comprimentoM, area: m.areaM2, placas: somaDe(m.id) }))
    .filter((m) => m.placas !== 0);
  const valorFiltrado = linhas.filter((l) => contam.includes(l.tipo)).reduce((n, l) => n + l.placas, 0);
  const resumo = dados.setores.find((s) => s.setorId === setorId);
  return {
    // Sem filtro, o número é o do resumo (a mesma fonte da tela do setor e da Fábrica, SCRUM-67 CA2).
    valor: ids === null && resumo ? resumo.valor : valorFiltrado,
    porMedida: porMedida.map(({ metros, placas }) => ({ metros, placas })),
    area: porMedida.reduce((n, m) => n + m.placas * m.area, 0),
    semProducao: todas.length === 0,
    soma: somar(linhas),
  };
}

// ---------------------------------------------------------------------------
// Estado do setor
// ---------------------------------------------------------------------------

export type TomEstado = "boa" | "atencao" | "neutro";

export type EstadoDoSetorRH = { texto: string; tom: TomEstado; alerta: boolean };

/** Minutos inteiros desde `desde`, na hora do servidor estimada agora. */
export function minutosDesde(desde: string, agoraMs: number): number {
  return Math.max(0, Math.floor((agoraMs - new Date(desde).getTime()) / 60_000));
}

/** "Rodando", "Pausado · café · 4 min", "Parado há 12 min · sem motivo", "Sem produção hoje", "Dia fechado". */
export function estadoDoSetorRH(s: Pick<ResumoSetor, "situacao" | "parada">, agoraMs: number): EstadoDoSetorRH {
  const p = s.parada;
  if (s.situacao === "pausado" && p?.tipo === "pausado") {
    return { texto: `Pausado · ${textoDaPausa(p)} · ${minutosDesde(p.desde, agoraMs)} min`, tom: "atencao", alerta: false };
  }
  if (s.situacao === "parado_sem_motivo" && p?.tipo === "parado_sem_motivo") {
    return { texto: `Parado há ${minutosDesde(p.desde, agoraMs)} min · sem motivo`, tom: "atencao", alerta: true };
  }
  if (s.situacao === "sem_producao") return { texto: "Sem produção hoje", tom: "neutro", alerta: false };
  if (s.situacao === "fechado") return { texto: "Dia fechado", tom: "neutro", alerta: false };
  return { texto: "Rodando", tom: "boa", alerta: false };
}

// ---------------------------------------------------------------------------
// Etapas (Produção hoje)
// ---------------------------------------------------------------------------

const NOME_CAPS: Record<SetorId, string> = { inj: "INJETORA", mon: "MONTAGEM", tes: "TESTE & EMBALAGEM" };
const NOME_CURTO: Record<SetorId, string> = { inj: "INJETORA", mon: "MONTAGEM", tes: "TESTE & EMB." };
/** Nome para o leitor de tela ("e" no lugar do "&"). */
const NOME_FALADO: Record<SetorId, string> = { inj: "Injetora", mon: "Montagem", tes: "Teste e Embalagem" };
const PLACAS_DE: Record<SetorId, string> = { inj: "placas boas", mon: "placas montadas", tes: "placas embaladas" };
const PASSO: Record<SetorId, 1 | 2 | 3> = { inj: 1, mon: 2, tes: 3 };

export type FaixaTeste = {
  testadas: number;
  embaladas: number;
  reprovadas: number;
  /** % de aprovação, 1 casa ("86,3%"). */
  aprovacao: string;
  rotulo: string;
};

export type ChipEtapa = { rotulo: string; valor: string };

export type Etapa = {
  setorId: SetorId;
  passo: 1 | 2 | 3;
  nome: string;
  nomeCaps: string;
  nomeCurto: string;
  /** "boas", "montadas", "embaladas". */
  unidade: string;
  valor: number;
  meta: number;
  /** % real da meta (112, não 100); o anel trava sozinho. `null` com meta zero. */
  pct: number | null;
  estado: EstadoDoSetorRH;
  chips: ChipEtapa[];
  /** Chip tracejado quando não há o que mostrar: "sem produção" ou "sem 2 m". */
  chipVazio: string | null;
  /** Só Teste & Embalagem, com alguma placa testada. */
  teste: FaixaTeste | null;
  /** `aria-label` do cartão inteiro. */
  rotulo: string;
};

function etapa(s: ResumoSetor, dados: AgoraRH, filtro: FiltroMedida, agoraMs: number): Etapa {
  const ids = idsDoFiltro(dados.detalhe, filtro);
  const n = numerosDoSetor(s.setorId, dados, ids);
  const pct = pctMeta(n.valor, s.meta);
  const estado = estadoDoSetorRH(s, agoraMs);
  const chips = n.porMedida.map((m) => ({ rotulo: formatarMedida(m.metros, "curta"), valor: formatarNumero(m.placas) }));

  let teste: FaixaTeste | null = null;
  let extra = "";
  if (s.setorId === "tes") {
    const pacotes = q(n.soma, "tes_pacote");
    const defeitos = q(n.soma, "tes_defeito_caninho") + q(n.soma, "tes_defeito_cabecote");
    const t = contaTestadas(n.valor, defeitos);
    if (chips.length) chips.push({ rotulo: "pacotes", valor: formatarNumero(pacotes) });
    extra = `, ${formatarNumero(pacotes)} pacotes`;
    if (t > 0) {
      const apr = formatarPct(aprovacao(n.valor, defeitos));
      teste = {
        testadas: t,
        embaladas: n.valor,
        reprovadas: defeitos,
        aprovacao: apr,
        rotulo: `${formatarNumero(t)} testadas: ${formatarNumero(n.valor)} aprovadas e embaladas, ${formatarNumero(defeitos)} reprovadas.`,
      };
      extra += `; ${formatarNumero(t)} testadas, ${apr} aprovadas`;
    }
  }

  const nome = NOME_FALADO[s.setorId];
  return {
    setorId: s.setorId,
    passo: PASSO[s.setorId],
    nome: s.nome,
    nomeCaps: NOME_CAPS[s.setorId],
    nomeCurto: NOME_CURTO[s.setorId],
    unidade: s.unidade,
    valor: n.valor,
    meta: s.meta,
    pct,
    estado,
    chips,
    chipVazio: chips.length ? null : n.semProducao || filtro === null ? "sem produção" : `sem ${formatarMedida(filtro, "curta")}`,
    teste,
    rotulo:
      `${nome}: ${formatarNumero(n.valor)} ${PLACAS_DE[s.setorId]} de ${formatarNumero(s.meta)}, ` +
      `${formatarPct(pct, 0)} da meta do dia${extra}. ${estado.texto}. Ver ${nome}.`,
  };
}

/** Os três cartões de etapa, na ordem do fluxo. */
export function etapasDoAgora(dados: AgoraRH, filtro: FiltroMedida, agoraMs: number): Etapa[] {
  return dados.setores.map((s) => etapa(s, dados, filtro, agoraMs));
}

/** Legenda de "Produção hoje": com as três metas iguais, `% da meta · 270 por dia`; senão `% da meta do dia`. */
export function legendaDaMeta(dados: Pick<AgoraRH, "setores">): string {
  const metas = new Set(dados.setores.map((s) => s.meta));
  return metas.size === 1 ? `% da meta · ${formatarNumero([...metas][0])} por dia` : "% da meta do dia";
}

// ---------------------------------------------------------------------------
// Números de hoje
// ---------------------------------------------------------------------------

export type IdNumero = "area" | "eficiencia" | "aprovacao" | "estoque";

export type NumeroDeHoje = {
  id: IdNumero;
  rotulo: string;
  valor: string;
  unidade: string;
  nota: string;
  dica: string;
};

/** Medida do card de estoque: a filtrada; com Todas, a do lote aberto no Teste; sem lote, 3 m. */
export function medidaDoEstoque(detalhe: DetalheAgora, filtro: FiltroMedida): number {
  if (filtro !== null) return filtro;
  const doLote = detalhe.medidas.find((m) => m.id === detalhe.lotes.tes)?.comprimentoM;
  return doLote ?? 3;
}

export function numerosDeHoje(dados: AgoraRH, filtro: FiltroMedida): NumeroDeHoje[] {
  const ids = idsDoFiltro(dados.detalhe, filtro);
  const inj = numerosDoSetor("inj", dados, ids);
  const mon = numerosDoSetor("mon", dados, ids);
  const tes = numerosDoSetor("tes", dados, ids);

  const c = contagemInjetora(inj.soma);
  const boas = inj.valor;
  const perdidas = perdas(c);
  const efi = eficiencia(c);

  const defeitos = q(tes.soma, "tes_defeito_caninho") + q(tes.soma, "tes_defeito_cabecote");
  const t = contaTestadas(tes.valor, defeitos);

  const metros = medidaDoEstoque(dados.detalhe, filtro);
  const idEstoque = dados.detalhe.medidas.find((m) => m.comprimentoM === metros)?.id;
  const estoque = dados.detalhe.estoque.find((e) => e.medidaId === idEstoque);
  const temEstoque = estoque?.pacotes !== null && estoque?.pacotes !== undefined;

  return [
    {
      id: "area",
      rotulo: "Área hoje",
      valor: formatarNumero(inj.area + mon.area + tes.area, 1),
      unidade: "m²",
      nota: "3 setores somados",
      dica: "Placas boas da Injetora, montadas e embaladas, em m² (2 m = 1 m², 3 m = 1,5 m², 4 m = 2 m², 5 m = 2,5 m²).",
    },
    {
      id: "eficiencia",
      rotulo: "Eficiência injetora",
      valor: formatarPct(efi),
      unidade: "",
      nota: efi === null ? "sem placas" : `${formatarNumero(boas)} boas · ${formatarNumero(perdidas)} perdas`,
      dica: "boas ÷ (boas + perdas)",
    },
    {
      id: "aprovacao",
      rotulo: "Aprovação no teste",
      valor: formatarPct(aprovacao(tes.valor, defeitos)),
      unidade: "",
      nota: t > 0 ? `${formatarNumero(tes.valor)} de ${formatarNumero(t)}` : "sem testes",
      dica: "embaladas ÷ testadas",
    },
    {
      id: "estoque",
      rotulo: `Estoque ${formatarMedida(metros, "curta")}`,
      valor: temEstoque ? formatarNumero(estoque!.pacotes!) : "—",
      unidade: temEstoque ? "pacotes" : "",
      nota: temEstoque ? `${formatarNumero(estoque!.placas ?? 0)} placas` : "sem dados",
      dica: "Pacotes no estoque desta medida (o que o Teste & Embalagem fechou, menos o que saiu).",
    },
  ];
}
