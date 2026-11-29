// Contas da tela RH · Pausas (SCRUM-77/78/79): filtros, números, barras por motivo, linha do tempo, registro e
// "Setores agora", a partir da leitura única (`DadosPausasRH`) e do resumo ao vivo (`/api/agora`).
// Puras (sem React, banco ou relógio próprio): o "agora" entra como argumento. As somas são de `resumoPausas`.
import type { LinhaBarra } from "@/components/graficos/BarrasHorizontais";
import type { TrilhaSetor } from "@/components/graficos/TrilhasDoDia";
import type { ResumoAgora } from "@/lib/consultas/agora";
import type { CategoriaRH, DadosPausasRH, MotivoRH, PausaRH } from "@/lib/consultas/pausas-rh";
import { MOTIVOS_DE_PAUSA } from "@/lib/db/catalogo-pausas";
import {
  CHAVE_SEM_MOTIVO,
  formatarTempoParado,
  minutosDaPausa,
  type ResumoPausas,
  resumoPausas,
} from "@/lib/dominio/pausas-resumo";
import type { SetorId } from "@/lib/dominio/tablets";
import { COR_SETOR, fundoDaPausa, LISTRA_SEM_MOTIVO, type TomPausa } from "@/lib/graficos/cores";
import { formatarData, formatarDataCurta, formatarHora } from "@/lib/formatar";

export const SETORES: readonly SetorId[] = ["inj", "mon", "tes"];
export const NOME_SETOR: Record<SetorId, string> = { inj: "Injetora", mon: "Montagem", tes: "Teste & Embalagem" };
export const NOME_CURTO: Record<SetorId, string> = { inj: "Injetora", mon: "Montagem", tes: "Teste & Emb." };

export type Periodo = "hoje" | "ontem" | "mes";
export type FiltrosPausas = { periodo: Periodo; setor: SetorId | null; motivo: string | null };

export const lerPeriodo = (v: string | null | undefined): Periodo => (v === "ontem" || v === "mes" ? v : "hoje");
export const lerSetor = (v: string | null | undefined): SetorId | null =>
  (SETORES as readonly string[]).includes(v ?? "") ? (v as SetorId) : null;

/** "Sem motivo" ou uma categoria não planejada do catálogo. */
export function lerMotivo(v: string | null | undefined, categorias: readonly CategoriaRH[]): string | null {
  if (!v) return null;
  if (v === CHAVE_SEM_MOTIVO) return v;
  return categorias.some((c) => c.id === v && !c.planejada) ? v : null;
}

// ---------------------------------------------------------------------------
// Período
// ---------------------------------------------------------------------------

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "novembro". */
export const nomeDoMes = (dia: string) => MESES[Number(dia.slice(5, 7)) - 1];
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

export type OpcaoPeriodo = { valor: Periodo; texto: string; longo: string };

/** Segmentado: "Hoje · Ontem · Novembro"; folha do celular: "Hoje · Ontem · 09/11 · Novembro até agora". */
export function opcoesDePeriodo(dados: Pick<DadosPausasRH, "ontem" | "dia">): OpcaoPeriodo[] {
  const mes = maiuscula(nomeDoMes(dados.dia));
  return [
    { valor: "hoje", texto: "Hoje", longo: "Hoje" },
    { valor: "ontem", texto: "Ontem", longo: `Ontem · ${ddmm(dados.ontem)}` },
    { valor: "mes", texto: mes, longo: `${mes} até agora` },
  ];
}

/** "hoje, 07:00 até agora" · "segunda, 09/11" · "novembro, 03/11 até agora". */
export function textoDoPeriodo(dados: DadosPausasRH, periodo: Periodo): string {
  if (periodo === "ontem") return formatarData(dados.ontem).toLowerCase();
  if (periodo === "mes") return `${nomeDoMes(dados.dia)}, ${ddmm(dados.primeiroDiaDoMes)} até agora`;
  return `hoje, ${inicioDoEixo(dados)} até agora`;
}

/** Selo "ter 10/11 · 09:49". */
export const seloDoDia = (dados: Pick<DadosPausasRH, "dia">, agoraMs: number) =>
  `${formatarDataCurta(dados.dia)} · ${formatarHora(new Date(agoraMs))}`;

const noPeriodo = (dados: DadosPausasRH, periodo: Periodo, dia: string) =>
  periodo === "hoje" ? dia === dados.dia : periodo === "ontem" ? dia === dados.ontem : dia >= dados.inicioMes && dia <= dados.dia;

/** As pausas do período e do setor (sem o filtro de motivo). */
export function pausasDoFiltro(dados: DadosPausasRH, periodo: Periodo, setor: SetorId | null): PausaRH[] {
  return dados.pausas.filter((p) => noPeriodo(dados, periodo, p.dia) && (!setor || p.setorId === setor));
}

export function resumoDoFiltro(dados: DadosPausasRH, periodo: Periodo, setor: SetorId | null, agoraMs: number): ResumoPausas {
  const dispensas = dados.dispensas.filter((d) => noPeriodo(dados, periodo, d.dia) && (!setor || d.setorId === setor)).length;
  return resumoPausas(pausasDoFiltro(dados, periodo, setor), {
    agora: new Date(agoraMs),
    dispensas,
    ordem: dados.config.categorias.map((c) => c.id),
  });
}

const QUANDO: Record<Periodo, string> = { hoje: "hoje", ontem: "ontem", mes: "" };
const quandoDoPeriodo = (dados: DadosPausasRH, p: Periodo) => (p === "mes" ? nomeDoMes(dados.dia) : QUANDO[p]);

// ---------------------------------------------------------------------------
// Números
// ---------------------------------------------------------------------------

export type IdNumeroPausa = "parado" | "paradas" | "avisos" | "causa";

export type NumeroPausa = {
  id: IdNumeroPausa;
  rotulo: string;
  valor: string;
  nota: string;
  dica: string;
  /** "atencao": avisos sem resposta (amarelo). */
  tom?: "atencao";
  /** Cor (token da categoria) do valor da maior causa. */
  cor?: string;
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function numerosDasPausas(dados: DadosPausasRH, periodo: Periodo, setor: SetorId | null, agoraMs: number): NumeroPausa[] {
  const r = resumoDoFiltro(dados, periodo, setor, agoraMs);
  const causa = r.maiorCausa ? dados.config.categorias.find((c) => c.id === r.maiorCausa!.categoriaId) : undefined;
  return [
    {
      id: "parado",
      rotulo: "Tempo parado",
      valor: formatarTempoParado(r.tempoParadoMin),
      nota: `sem contar refeição · ${quandoDoPeriodo(dados, periodo)}`,
      dica: "Soma das paradas não planejadas: tudo menos refeição. Inclui as paradas sem motivo.",
    },
    {
      id: "paradas",
      rotulo: "Paradas",
      valor: String(r.paradas),
      nota: `+ ${r.refeicoes} de refeição`,
      dica: "Cada vez que um setor parou por um motivo que não é refeição.",
    },
    {
      id: "avisos",
      rotulo: "Avisos do tablet",
      valor: String(r.avisos),
      nota: r.semResposta > 0 ? `${r.semResposta} sem resposta · classificar` : "todos respondidos",
      dica: "O tablet avisa quando o setor fica sem contar pelo tempo definido em Motivos e regras e ninguém apertou Pausar.",
      ...(r.semResposta > 0 ? { tom: "atencao" as const } : {}),
    },
    {
      id: "causa",
      rotulo: "Maior causa",
      valor: causa?.nome ?? "—",
      nota: r.maiorCausa ? `${formatarTempoParado(r.maiorCausa.minutos)} · ${r.maiorCausa.pctDoParado}% do tempo parado` : "nenhuma parada",
      dica: "O motivo com mais tempo parado no período.",
      ...(causa ? { cor: causa.cor } : {}),
    },
  ];
}

// ---------------------------------------------------------------------------
// Tempo parado por motivo
// ---------------------------------------------------------------------------

export type BarrasPorMotivo = {
  linhas: LinhaBarra[];
  /** "1h26 hoje · toque para filtrar". */
  nota: string;
  refeicao: { tempo: string; pausas: string };
};

export function barrasPorMotivo(dados: DadosPausasRH, periodo: Periodo, setor: SetorId | null, agoraMs: number): BarrasPorMotivo {
  const r = resumoDoFiltro(dados, periodo, setor, agoraMs);
  const linhas: LinhaBarra[] = [];
  for (const c of dados.config.categorias) {
    if (c.planejada) continue;
    const t = r.porCategoria[c.id];
    if (!t || t.paradas === 0) continue;
    const tempo = formatarTempoParado(t.minutos);
    const extra = plural(t.paradas, "parada", "paradas");
    linhas.push({ id: c.id, nome: c.nome, valor: t.minutos, texto: tempo, extra, cor: c.cor, marca: true, rotulo: `${c.nome}: ${tempo}, ${extra}` });
  }
  const sem = r.porCategoria[CHAVE_SEM_MOTIVO] ?? { minutos: 0, paradas: 0 };
  const extraSem = plural(sem.paradas, "parada", "paradas");
  const tempoSem = sem.paradas ? formatarTempoParado(sem.minutos) : "—";
  linhas.push({
    id: CHAVE_SEM_MOTIVO,
    nome: "Sem motivo",
    valor: sem.minutos,
    texto: tempoSem,
    extra: extraSem,
    cor: LISTRA_SEM_MOTIVO,
    marca: true,
    rotulo: `Sem motivo: ${sem.paradas ? tempoSem : "nenhuma"}, ${extraSem}`,
  });
  const quando = quandoDoPeriodo(dados, periodo);
  return {
    linhas,
    nota: `${formatarTempoParado(r.tempoParadoMin)} ${quando} · toque para filtrar`,
    refeicao: { tempo: r.refeicoes ? formatarTempoParado(r.refeicaoMin) : "—", pausas: plural(r.refeicoes, "pausa", "pausas") },
  };
}

// ---------------------------------------------------------------------------
// Linha do tempo · hoje
// ---------------------------------------------------------------------------

const TOM_DA_CATEGORIA: Record<string, TomPausa> = {
  manutencao: "manutencao",
  falta_material: "material",
  troca_medida: "troca",
  refeicao: "refeicao",
  energia_ar_agua: "energia",
  pessoas: "pessoas",
  outro: "outro",
};

export const tomDaPausa = (categoriaId: string | null): TomPausa =>
  categoriaId ? (TOM_DA_CATEGORIA[categoriaId] ?? "outro") : "sem";

/** Fundo CSS da categoria (ou a listra de "Sem motivo"). */
export const corDaCategoria = (categoriaId: string | null) => fundoDaPausa(tomDaPausa(categoriaId));

/** Início do eixo: o mais cedo entre os inícios de jornada ("07:00"). */
export const inicioDoEixo = (dados: Pick<DadosPausasRH, "config">) =>
  SETORES.map((s) => dados.config.inicioJornada[s]).toSorted()[0] ?? "07:00";

const hhmm = (iso: string) => formatarHora(iso);

export type LinhaDoTempo = { inicio: string; fim: string; trilhas: TrilhaSetor[] };

/** Sempre hoje: do início da jornada até agora. O filtro de setor só esmaece. */
export function linhaDoTempoDeHoje(dados: DadosPausasRH, setor: SetorId | null, agoraMs: number): LinhaDoTempo {
  const inicio = inicioDoEixo(dados);
  const agora = hhmm(new Date(agoraMs).toISOString());
  const fim = agora > inicio ? agora : inicio;
  const nomes = new Map(dados.config.categorias.map((c) => [c.id, c.nome]));
  const trilhas = SETORES.map((s) => ({
    id: s,
    nome: NOME_SETOR[s],
    cor: COR_SETOR[s],
    esmaecida: setor !== null && setor !== s,
    blocos: dados.pausas
      .filter((p) => p.dia === dados.dia && p.setorId === s)
      .map((p) => {
        const ini = hhmm(p.inicio);
        const fimB = p.fim ? hhmm(p.fim) : null;
        return {
          inicio: ini < inicio ? inicio : ini,
          fim: fimB !== null && fimB < inicio ? inicio : fimB,
          tom: tomDaPausa(p.categoriaId),
          categoria: p.categoriaId ? (nomes.get(p.categoriaId) ?? "Outro") : "Sem motivo",
        };
      }),
  }));
  return { inicio, fim, trilhas };
}

// ---------------------------------------------------------------------------
// Registro de pausas
// ---------------------------------------------------------------------------

export type OrigemDaLinha = { texto: string; atencao: boolean; icone: "pausa" | "alerta" | "usuario" };

export type LinhaRegistro = {
  id: string;
  setorId: SetorId;
  /** "08:12–08:31" ou só "09:45" (em andamento). */
  quando: string;
  /** "19 min"; com "ontem · " fora do período Ontem. `null` em andamento. */
  duracao: string | null;
  /** "Manutenção › Molde", "Outro", "Sem motivo". */
  motivo: string;
  /** Descrição do operador e a do RH (nesta ordem). */
  descricoes: string[];
  origem: OrigemDaLinha;
  semMotivo: boolean;
  planejada: boolean;
  emAndamento: boolean;
};

function origemDaPausa(p: PausaRH): OrigemDaLinha {
  switch (p.origem) {
    case "rh":
      return { texto: "Classificada pelo RH", atencao: false, icone: "usuario" };
    case "aviso_respondido":
      return { texto: `Aviso do tablet · respondeu ${p.respondidaEm ? hhmm(p.respondidaEm) : "—"}`, atencao: false, icone: "alerta" };
    case "aviso_sem_resposta":
      return p.categoriaId
        ? { texto: "Classificada pelo RH", atencao: false, icone: "usuario" }
        : { texto: `Aviso às ${p.avisoEm ? hhmm(p.avisoEm) : "—"} · sem resposta`, atencao: true, icone: "alerta" };
    default:
      return { texto: "Operador pausou", atencao: false, icone: "pausa" };
  }
}

/** "Manutenção › Molde"; só a categoria quando não há motivo; "Sem motivo". */
export function textoDoMotivo(p: Pick<PausaRH, "categoriaId" | "motivoTexto">, categorias: readonly CategoriaRH[]): string {
  if (!p.categoriaId) return "Sem motivo";
  const nome = categorias.find((c) => c.id === p.categoriaId)?.nome ?? "Outro";
  return p.motivoTexto ? `${nome} › ${p.motivoTexto}` : nome;
}

/** Registro: no mês só hoje e ontem; mais recente primeiro; com o filtro de motivo. */
export function linhasDoRegistro(dados: DadosPausasRH, filtros: FiltrosPausas, agoraMs: number): LinhaRegistro[] {
  const agora = new Date(agoraMs);
  const dias = filtros.periodo === "hoje" ? [dados.dia] : filtros.periodo === "ontem" ? [dados.ontem] : [dados.dia, dados.ontem];
  return dados.pausas
    .filter((p) => dias.includes(p.dia) && (!filtros.setor || p.setorId === filtros.setor))
    .filter((p) => !filtros.motivo || (filtros.motivo === CHAVE_SEM_MOTIVO ? !p.categoriaId : p.categoriaId === filtros.motivo && !p.planejada))
    .toSorted((a, b) => b.inicio.localeCompare(a.inicio))
    .map((p) => {
      const emAndamento = p.fim === null;
      const prefixo = filtros.periodo !== "ontem" && p.dia === dados.ontem ? "ontem · " : "";
      return {
        id: p.id,
        setorId: p.setorId,
        quando: emAndamento ? hhmm(p.inicio) : `${hhmm(p.inicio)}–${hhmm(p.fim!)}`,
        duracao: emAndamento ? null : `${prefixo}${formatarTempoParado(minutosDaPausa(p, agora))}`,
        motivo: textoDoMotivo(p, dados.config.categorias),
        descricoes: [p.descricao, p.descricaoRh].filter((d): d is string => Boolean(d?.trim())),
        origem: origemDaPausa(p),
        semMotivo: !p.categoriaId,
        planejada: p.planejada,
        emAndamento,
      };
    });
}

/** "7 pausas hoje" · "1 pausa ontem" · "novembro tem 24 paradas e 32 refeições · aqui, hoje e ontem". */
export function notaDoRegistro(dados: DadosPausasRH, filtros: FiltrosPausas, linhas: number, agoraMs: number): string {
  if (filtros.periodo === "mes") {
    const r = resumoDoFiltro(dados, "mes", filtros.setor, agoraMs);
    return `${nomeDoMes(dados.dia)} tem ${plural(r.paradas, "parada", "paradas")} e ${plural(r.refeicoes, "refeição", "refeições")} · aqui, hoje e ontem`;
  }
  return `${plural(linhas, "pausa", "pausas")} ${filtros.periodo}`;
}

// ---------------------------------------------------------------------------
// Setores agora (não depende do período)
// ---------------------------------------------------------------------------

export type CartaoAgora = {
  setorId: SetorId;
  nome: string;
  tom: "rodando" | "pausado" | "alerta" | "neutro";
  estado: string;
  linha1: string;
  linha2: string;
  esmaecido: boolean;
};

const CONTAGEM: Record<SetorId, string> = { inj: "Última placa", mon: "Último pulso", tes: "Último registro" };

export function setoresAgora(
  resumo: ResumoAgora | null,
  dados: DadosPausasRH,
  setor: SetorId | null,
  agoraMs: number,
): CartaoAgora[] {
  return SETORES.map((s) => {
    const r = resumo?.setores.find((x) => x.setorId === s);
    const regra = `avisa depois de ${dados.config.minutos[s]} min sem contar`;
    const base = { setorId: s, nome: NOME_SETOR[s], esmaecido: setor !== null && setor !== s };
    const minutosDesde = (iso: string) => Math.max(0, Math.floor((agoraMs - new Date(iso).getTime()) / 60_000));
    const p = r?.parada;
    if (r?.situacao === "pausado" && p?.tipo === "pausado") {
      const aberta = dados.pausas.find((x) => x.id === p.id);
      const quem = aberta?.origem === "aviso_respondido" ? "o tablet avisou" : aberta?.origem === "rh" ? "pelo RH" : "o operador pausou";
      return {
        ...base,
        tom: "pausado",
        estado: `Pausado · ${minutosDesde(p.desde)} min`,
        linha1: p.motivo ? `${p.categoria} › ${p.motivo}` : p.categoria,
        linha2: `desde ${hhmm(p.desde)} · ${quem}`,
      };
    }
    if (r?.situacao === "parado_sem_motivo" && p?.tipo === "parado_sem_motivo") {
      return {
        ...base,
        tom: "alerta",
        estado: `Parado · ${minutosDesde(p.desde)} min`,
        linha1: "Sem motivo",
        linha2: `desde ${hhmm(p.desde)} · o tablet avisou às ${hhmm(p.avisoEm)}`,
      };
    }
    if (r?.situacao === "fechado") return { ...base, tom: "neutro", estado: "Dia fechado", linha1: r.ultimoEm ? `${CONTAGEM[s]} às ${hhmm(r.ultimoEm)}` : "Sem registro hoje", linha2: regra };
    if (!r || r.situacao === "sem_producao") return { ...base, tom: "neutro", estado: "Sem produção hoje", linha1: "Nenhuma contagem hoje", linha2: regra };
    return {
      ...base,
      tom: "rodando",
      estado: "Rodando",
      linha1: r.ultimoEm ? `${CONTAGEM[s]} às ${hhmm(r.ultimoEm)}` : "Rodando",
      linha2: regra,
    };
  });
}

// ---------------------------------------------------------------------------
// Catálogo (Classificar e Motivos e regras)
// ---------------------------------------------------------------------------

/** Categorias de lista única (os três setores): as que têm `comum` no seed (Refeição, Energia, Pessoas). */
export const LISTA_UNICA: ReadonlySet<string> = new Set(
  Object.entries(MOTIVOS_DE_PAUSA)
    .filter(([, l]) => l.comum)
    .map(([id]) => id),
);

/** Categoria sem segundo passo (Outro). */
export const semLista = (c: Pick<CategoriaRH, "pergunta" | "id">) => c.id === "outro" || c.pergunta === null;

/** Motivos ativos da categoria para o setor: os do setor e depois os comuns, cada grupo na ordem. */
export function motivosDoSetor(c: CategoriaRH, setor: SetorId): MotivoRH[] {
  return c.motivos
    .filter((m) => m.setorId === null || m.setorId === setor)
    .toSorted((a, b) => Number(a.setorId === null) - Number(b.setorId === null) || a.ordem - b.ordem);
}

/** O botão "Salvar motivo" pode gravar: categoria escolhida e, se ela tem lista para o setor, um motivo. */
export function podeSalvarClassificacao(c: CategoriaRH | undefined, motivoId: string | null, setor: SetorId): boolean {
  if (!c) return false;
  const lista = motivosDoSetor(c, setor);
  if (lista.length === 0) return motivoId === null;
  return motivoId !== null && lista.some((m) => m.id === motivoId);
}
