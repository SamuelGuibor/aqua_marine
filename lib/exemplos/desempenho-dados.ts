// Dias de exemplo do RH · Desempenho (quadros RH2-Desempenho-*), no nível do registro: 5 dias de novembro
// (03, 04, 05, 06 e 09/11) nos 3 setores, com pausas por categoria e pacotes de 8. A galeria monta o Desempenho
// com `entradaDoExemplo` (sem banco) e o teste de integração grava os mesmos registros no PGlite: os dois passam
// pelas mesmas contas.
//
// Montados para fechar os números do protótipo que os cards pedem (SCRUM-69 a 73):
// - Placas 4.640 (1.504 + 1.696 + 1.440), Área 7.313 m², Perdas 262 (40 da Injetora + 222 do Teste), 137h51 produtivas
//   e 4h41 paradas; série 801 · 695 · 565 · 415 · 660; células 276 · 390 · 270 e Montagem 06/11 = 185;
//   Injetora 09/11 e Teste 09/11 iguais aos do Histórico (lib/exemplos/historico-dados.ts);
//   136 pacotes de 10 e 10 de 8; operadoras 766 · 413 · 364 · 153; medidas (Montagem + Teste) 2.343 · 407 · 386 · 0;
//   paradas 1h46 manutenção · 1h05 material · 48 min troca · 1h02 outros; ciclos 2.762.
// - O protótipo não fecha consigo mesmo em alguns pontos (ver .card/contexto.md): eficiência 97,4% (não 97,8%),
//   perdas de 3 m 210 (não 170), defeitos 67 × 155, área da Montagem 09/11 652,5 m².
import { CATEGORIAS_DE_PAUSA } from "../db/catalogo-pausas";
import {
  type ConfigDoDesempenho,
  type EntradaDesempenho,
  type EntradaRegistro,
  type ExtrasDoDesempenho,
  type PacotesDoDia,
  type PausaDoPeriodo,
  type PerdaPorTipo,
  type PeriodoComGrade,
  trechoDeLeitura,
} from "../dominio/desempenho";
import { type HistoricoDoSetor, montarHistorico, type OrigemRegistro } from "../dominio/historico";
import type { SetorId } from "../dominio/tablets";
import {
  contaDoExemplo,
  dadosDoExemplo,
  type DiaExemplo,
  idDaMedida,
  instanteLocal,
  META_EXEMPLO,
  MEDIDAS_EXEMPLO,
  type PausaExemplo,
  type RegistroExemplo,
} from "./historico-dados";

/** Hoje nos quadros: 10/11 às 09:49 (o dia em andamento não entra no Desempenho). */
export const AGORA_DESEMPENHO = "2026-11-10T12:49:00.000Z";
export const HOJE_DESEMPENHO = "2026-11-10";

export const NOME_DO_TABLET: Record<SetorId, string> = {
  inj: "Tablet Injetora",
  mon: "Tablet Montagem",
  tes: "Tablet Teste/Embalagem",
};

/** Pausa com a categoria do catálogo (lib/db/catalogo-pausas.ts); sem categoria = "Sem motivo". */
export type PausaDesempenho = PausaExemplo & { categoria?: string };

export type RegistroDesempenho = RegistroExemplo & {
  /** Correção da Administração (linha `rh` com `correcao_id`). Padrão: toque. */
  natureza?: "toque" | "correcao";
};

export type DiaDesempenho = Omit<DiaExemplo, "pausas" | "registros"> & {
  setor: SetorId;
  pausas: PausaDesempenho[];
  registros: RegistroDesempenho[];
};

const doisDigitos = (n: number) => String(n).padStart(2, "0");
const hhmm = (min: number) => `${doisDigitos(Math.floor(min / 60))}:${doisDigitos(min % 60)}`;
const emMin = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

/**
 * Um dia que começa às 07:00 e fecha depois de `produtivo` minutos mais as paradas (em sequência a partir das
 * 09:00) e, se houver, a refeição (planejada, às 12:00).
 */
function dia(
  setor: SetorId,
  data: string,
  produtivo: number,
  paradas: readonly [string, number][],
  registros: RegistroDesempenho[],
  refeicao = 0,
): DiaDesempenho {
  const ini = "07:00";
  const pausas: PausaDesempenho[] = [];
  let cursor = 9 * 60;
  for (const [categoria, min] of paradas) {
    pausas.push({ inicio: hhmm(cursor), fim: hhmm(cursor + min), planejada: false, categoria });
    cursor += min + 15;
  }
  if (refeicao) pausas.push({ inicio: "12:00", fim: hhmm(12 * 60 + refeicao), planejada: true, categoria: "refeicao" });
  const total = produtivo + paradas.reduce((s, [, m]) => s + m, 0) + refeicao;
  return {
    setor,
    dia: data,
    inicio: ini,
    fim: hhmm(emMin(ini) + total),
    origem: "tablet",
    tablet: NOME_DO_TABLET[setor],
    pausas,
    registros,
  };
}

const boas = (quantidade: number, medida: number, tipo: "inj_boa2" | "inj_boa1" = "inj_boa2"): RegistroDesempenho => ({
  tipo,
  quantidade,
  medida,
});
const vazio = (quantidade: number, medida: number): RegistroDesempenho => ({ tipo: "inj_vazio", quantidade, medida });
const perda = (tipo: RegistroDesempenho["tipo"], quantidade: number, medida: number): RegistroDesempenho => ({
  tipo,
  quantidade,
  medida,
});
const pacotes = (quantidade: number, medida: number, porPacote = 10): RegistroDesempenho => ({
  tipo: "tes_pacote",
  quantidade,
  placas: quantidade * porPacote,
  medida,
});
const defeito = (caninho: number, cabecote: number, medida: number): RegistroDesempenho[] => [
  ...(caninho ? [{ tipo: "tes_defeito_caninho" as const, quantidade: caninho, medida }] : []),
  ...(cabecote ? [{ tipo: "tes_defeito_cabecote" as const, quantidade: cabecote, medida }] : []),
];
const MESA: Record<string, number> = { Maiara: 1, Helena: 2, Maria: 3, Daniel: 4 };
const montou = (operadora: string, quantidade: number, medida: number, origem?: OrigemRegistro): RegistroDesempenho => ({
  tipo: "mon_placa",
  quantidade,
  medida,
  operadora,
  mesa: MESA[operadora],
  ...(origem ? { origem } : {}),
});

// ---------------------------------------------------------------------------
// Injetora: 1.504 boas, 40 perdidas, 30 vazios, 2.762 ciclos, 2.598,5 m², 50h34 produtivas
// ---------------------------------------------------------------------------

export const INJETORA_DESEMPENHO: DiaDesempenho[] = [
  dia("inj", "2026-11-03", 600, [["manutencao", 30]], [
    boas(300, 3), vazio(6, 3), perda("inj_perda_cab_meio", 4, 3), perda("inj_perda_can_total", 4, 3),
  ]),
  dia("inj", "2026-11-04", 600, [["manutencao", 25]], [
    boas(215, 3), boas(97, 4), vazio(6, 3), perda("inj_perda_cab_total", 5, 3), perda("inj_perda_can_meio", 4, 3),
  ]),
  dia("inj", "2026-11-05", 600, [["troca_medida", 20]], [
    boas(300, 4), vazio(6, 4), perda("inj_perda_cab_meio", 5, 4), perda("inj_perda_can_total", 4, 4),
  ]),
  dia("inj", "2026-11-06", 600, [["manutencao", 44]], [
    boas(316, 4, "inj_boa1"), vazio(6, 4), perda("inj_perda_can_meio", 4, 4), perda("inj_perda_cab_total", 4, 4),
  ]),
  // O mesmo 09/11 do Histórico da Injetora: 276 boas, 6 perdidas, 564 ciclos, 400 m², 10h34 produtivas.
  {
    setor: "inj",
    dia: "2026-11-09",
    inicio: "07:09:59",
    fim: "17:51",
    origem: "tablet",
    tablet: NOME_DO_TABLET.inj,
    pausas: [{ inicio: "10:00", fim: "10:07", planejada: false, categoria: "manutencao" }],
    registros: [
      boas(28, 2), vazio(3, 2), perda("inj_perda_cab_meio", 1, 2), perda("inj_perda_can_total", 2, 2),
      boas(248, 3), vazio(3, 3), perda("inj_perda_cab_meio", 1, 3), perda("inj_perda_can_total", 2, 3),
    ],
  },
];

// ---------------------------------------------------------------------------
// Montagem: 1.696 montadas (Maiara 766, Helena 413, Maria 364, Daniel 153), 2.554,5 m², 46h10 produtivas
// ---------------------------------------------------------------------------

export const MONTAGEM_DESEMPENHO: DiaDesempenho[] = [
  dia("mon", "2026-11-03", 540, [["falta_material", 27]], [
    montou("Maiara", 210, 3), montou("Helena", 120, 2), montou("Maria", 111, 2),
  ]),
  dia("mon", "2026-11-04", 540, [["energia_ar_agua", 20]], [
    montou("Maiara", 168, 3), montou("Helena", 117, 4), montou("Maria", 80, 3),
  ]),
  // 05/11: a Administração corrigiu 3 placas do Daniel (célula com o escudo).
  dia("mon", "2026-11-05", 535, [["troca_medida", 18]], [
    montou("Maiara", 138, 3), montou("Helena", 31, 3), montou("Maria", 63, 3), montou("Daniel", 80, 3),
    { ...montou("Daniel", 3, 3, "rh"), natureza: "correcao", em: "18:30" },
  ]),
  dia("mon", "2026-11-06", 555, [["pessoas", 22]], [
    montou("Maiara", 80, 3), montou("Helena", 45, 3), montou("Maria", 40, 3), montou("Daniel", 20, 3),
  ]),
  dia("mon", "2026-11-09", 600, [["troca_medida", 10]], [
    montou("Maiara", 170, 3), montou("Helena", 100, 4), montou("Maria", 55, 3), montou("Maria", 15, 2),
    montou("Daniel", 50, 4),
  ]),
];

// ---------------------------------------------------------------------------
// Teste & Embalagem: 1.440 embaladas (136 pacotes de 10 e 10 de 8), 222 defeitos (67 caninho, 155 cabeçote)
// ---------------------------------------------------------------------------

export const TESTE_DESEMPENHO: DiaDesempenho[] = [
  dia("tes", "2026-11-03", 510, [["energia_ar_agua", 20]], [pacotes(36, 3), ...defeito(6, 30, 3)]),
  dia("tes", "2026-11-04", 500, [], [pacotes(33, 3), ...defeito(5, 30, 3)]),
  dia("tes", "2026-11-05", 500, [], [pacotes(17, 3), pacotes(8, 4), ...defeito(8, 25, 3), ...defeito(0, 5, 4)]),
  dia("tes", "2026-11-06", 500, [], [pacotes(15, 3), pacotes(10, 2, 8), ...defeito(7, 20, 2), ...defeito(0, 13, 3)]),
  // O mesmo 09/11 do Histórico do Teste: 343 testadas, 270 embaladas, 73 defeitos, 27 pacotes, 7h37 produtivas.
  {
    setor: "tes",
    dia: "2026-11-09",
    inicio: "07:14",
    fim: "16:45",
    origem: "tablet",
    tablet: NOME_DO_TABLET.tes,
    pausas: [
      { inicio: "11:30", fim: "12:46", planejada: true, categoria: "refeicao" },
      { inicio: "14:00", fim: "14:38", planejada: false, categoria: "falta_material" },
    ],
    registros: [pacotes(6, 2), pacotes(15, 3), pacotes(6, 4), ...defeito(41, 32, 3)],
  },
];

export const DIAS_DESEMPENHO: Record<SetorId, DiaDesempenho[]> = {
  inj: INJETORA_DESEMPENHO,
  mon: MONTAGEM_DESEMPENHO,
  tes: TESTE_DESEMPENHO,
};

/** Um mês cheio (02 a 27/11, dias úteis) para o estado de limite: gráfico e matriz rolam de lado no bloco. */
export function mesCheio(): Record<SetorId, DiaDesempenho[]> {
  const dias: string[] = [];
  for (let d = 2; d <= 27; d++) {
    const data = `2026-11-${doisDigitos(d)}`;
    const semana = new Date(`${data}T12:00:00Z`).getUTCDay();
    if (semana !== 0 && semana !== 6) dias.push(data);
  }
  const fazer = (setor: SetorId, i: number, data: string): DiaDesempenho => {
    const v = 230 + ((i * 37) % 90);
    if (setor === "inj") return dia(setor, data, 560, [["manutencao", 10 + (i % 5)]], [boas(v, 3), perda("inj_perda_can_total", 2 + (i % 4), 3)]);
    if (setor === "mon") return dia(setor, data, 540, [["troca_medida", 8]], [montou("Maiara", Math.round(v * 0.6), 3), montou("Helena", v - Math.round(v * 0.6), 3)]);
    return dia(setor, data, 500, [], [pacotes(Math.round(v / 10), 3), ...defeito(4, 8 + (i % 6), 3)]);
  };
  return {
    inj: dias.map((d, i) => fazer("inj", i, d)),
    mon: dias.map((d, i) => fazer("mon", i + 3, d)),
    tes: dias.map((d, i) => fazer("tes", i + 6, d)),
  };
}

// ---------------------------------------------------------------------------
// Para a galeria e os testes puros: a entrada do Desempenho montada sem banco
// ---------------------------------------------------------------------------

const CATEGORIA = new Map(CATEGORIAS_DE_PAUSA.map((c) => [c.id, c]));

/** Os extras do período como a leitura do banco devolveria. */
export function extrasDoExemplo(dias: Readonly<Record<SetorId, readonly DiaDesempenho[]>>): ExtrasDoDesempenho {
  const todos = [...dias.inj, ...dias.mon, ...dias.tes];
  const pausas: PausaDoPeriodo[] = todos.flatMap((d) =>
    d.pausas
      .filter((p) => !p.planejada)
      .map((p) => {
        const c = p.categoria ? CATEGORIA.get(p.categoria) : undefined;
        return {
          setorId: d.setor,
          dia: d.dia,
          inicio: instanteLocal(d.dia, p.inicio),
          fim: instanteLocal(d.dia, p.fim),
          categoriaId: c?.id ?? null,
          categoria: c?.nome ?? null,
          cor: c?.cor ?? null,
          minutos: emMin(p.fim) - emMin(p.inicio),
        };
      }),
  );
  const pacotes: PacotesDoDia[] = dias.tes.flatMap((d) =>
    d.registros
      .filter((r) => r.tipo === "tes_pacote")
      .map((r) => ({
        dia: d.dia,
        medidaId: idDaMedida(r.medida),
        placasPorPacote: contaDoExemplo(r).placas / r.quantidade,
        pacotes: r.quantidade,
      })),
  );
  const perdasInj: PerdaPorTipo[] = dias.inj.flatMap((d) =>
    d.registros
      .filter((r) => r.tipo.startsWith("inj_perda_"))
      .map((r) => ({ dia: d.dia, medidaId: idDaMedida(r.medida), tipo: r.tipo, quantidade: r.quantidade })),
  );
  return { pausas, pacotes, perdasInj };
}

/** Históricos dos três setores de `de` a `ate` (sem medida), pela mesma `montarHistorico` da consulta. */
export function historicosDoExemplo(
  dias: Readonly<Record<SetorId, readonly DiaDesempenho[]>>,
  janela: { de: string; ate: string; hoje: string; agora: string },
): Record<SetorId, HistoricoDoSetor> {
  const um = (s: SetorId) => montarHistorico(dadosDoExemplo(s, dias[s], janela));
  return { inj: um("inj"), mon: um("mon"), tes: um("tes") };
}

export const CONFIG_EXEMPLO: ConfigDoDesempenho = {
  metas: (["inj", "mon", "tes"] as const).map((setorId) => ({ setorId, ...META_EXEMPLO })),
  diasUteis: 21,
  medidas: MEDIDAS_EXEMPLO,
};

/** A entrada de `montarDesempenho` para um período, com os dias de exemplo (padrão: os 5 dias do protótipo). */
export function entradaDoExemplo(
  periodo: PeriodoComGrade,
  {
    dias = DIAS_DESEMPENHO,
    hoje = HOJE_DESEMPENHO,
    agora = AGORA_DESEMPENHO,
    config = CONFIG_EXEMPLO,
  }: {
    dias?: Readonly<Record<SetorId, readonly DiaDesempenho[]>>;
    hoje?: string;
    agora?: string;
    config?: ConfigDoDesempenho;
  } = {},
): EntradaDesempenho {
  const { de, ate } = trechoDeLeitura(hoje);
  return {
    periodo,
    hoje,
    historicos: historicosDoExemplo(dias, { de, ate, hoje, agora }),
    extras: extrasDoExemplo(dias),
    config,
  };
}

/** A entrada de `montarRegistro` de um setor num dia, com os dias de exemplo. */
export function entradaDoRegistroExemplo(
  setorId: SetorId,
  dia: string,
  {
    dias = DIAS_DESEMPENHO,
    correcoes = [],
  }: { dias?: Readonly<Record<SetorId, readonly DiaDesempenho[]>>; correcoes?: EntradaRegistro["correcoes"] } = {},
): EntradaRegistro {
  const historico = montarHistorico(
    dadosDoExemplo(setorId, dias[setorId], { de: dia, ate: dia, hoje: HOJE_DESEMPENHO, agora: AGORA_DESEMPENHO }),
  );
  const { pacotes, perdasInj } = extrasDoExemplo(dias);
  const operadoras = new Map<string, EntradaRegistro["operadoras"][number]>();
  for (const d of dias.mon.filter((x) => x.dia === dia && setorId === "mon")) {
    for (const r of d.registros) {
      const chave = `${r.operadora}:${r.medida}`;
      const atual = operadoras.get(chave) ?? {
        operadoraId: r.operadora ? `op-${r.operadora}` : null,
        nome: r.operadora ?? null,
        medidaId: idDaMedida(r.medida),
        placas: 0,
      };
      atual.placas += contaDoExemplo(r).placas;
      operadoras.set(chave, atual);
    }
  }
  return {
    setorId,
    dia,
    historico,
    extras: { pacotes, perdasInj },
    operadoras: [...operadoras.values()],
    correcoes,
    medidas: MEDIDAS_EXEMPLO,
    metas: CONFIG_EXEMPLO.metas,
  };
}
