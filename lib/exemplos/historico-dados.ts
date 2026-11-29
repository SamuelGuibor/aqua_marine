// Dias de exemplo dos três históricos (quadros Tela-HistInjetora/HistMontagem/HistTeste-*), no nível do registro:
// cada dia diz os toques, as pausas e a jornada. A galeria monta `DadosDoHistorico` com `dadosDoExemplo` (sem
// banco) e o teste de integração grava os mesmos registros no PGlite: os dois passam pela mesma conta.
//
// Completados para fechar com o protótipo (o quadro só detalha um dia):
// - Injetora: só 09/11 tem detalhe; 03, 04, 05 e 06/11 fecham o resumo fixo do quadro (5 dias, 1.346 boas,
//   40 perdidas, 2.762 ciclos, 2.032,5 m², 51h36 produtivas, 1h00 parado).
// - Teste: dias e números do script do quadro; 06/11 começa 07:17 (no quadro, 14:17 não fecha com 7h40 produtivas).
// - Montagem: 10/11 (hoje), um dia fechado com zero (06/11) e um lançado pelo RH (05/11), dentro de "7 dias".
import type { DadosDoHistorico, OrigemRegistro } from "../dominio/historico";
import { somarDias } from "../dominio/historico";
import type { TipoRegistro } from "../dominio/producao";
import type { SetorId } from "../dominio/tablets";

/** Medidas do seed: id 1 = 2 m, 2 = 3 m, 3 = 4 m, 4 = 5 m. */
export const MEDIDAS_EXEMPLO = [
  { id: 1, comprimentoM: 2, areaM2: 1, ordem: 1, ativa: true },
  { id: 2, comprimentoM: 3, areaM2: 1.5, ordem: 2, ativa: true },
  { id: 3, comprimentoM: 4, areaM2: 2, ordem: 3, ativa: true },
  { id: 4, comprimentoM: 5, areaM2: 2.5, ordem: 4, ativa: true },
] as const;

export const idDaMedida = (metros: number) => metros - 1;

export type RegistroExemplo = {
  tipo: TipoRegistro;
  quantidade: number;
  /** Padrão: boa = quantidade; pacote = quantidade × 10; o resto 0. */
  placas?: number;
  /** Padrão: ciclos da Injetora (boa2 = 2, o resto 1). */
  ciclos?: number;
  medida: number;
  /** `HH:MM`; padrão = início do dia (ou 12:00). */
  em?: string;
  origem?: OrigemRegistro;
  operadora?: string;
  mesa?: number;
};

export type PausaExemplo = { inicio: string; fim: string; planejada: boolean };

export type DiaExemplo = {
  dia: string;
  /** `HH:MM[:SS]`; `null` = sem horário. */
  inicio: string | null;
  /** Hora do fechamento; `null` = dia em andamento. */
  fim: string | null;
  origem: OrigemRegistro;
  tablet?: string;
  semHorario?: boolean;
  fechadaComZero?: boolean;
  operadorasInformadas?: number;
  pausas?: PausaExemplo[];
  registros: RegistroExemplo[];
};

/** `2026-11-09` + `07:09` → instante em São Paulo (ISO). */
export const instanteLocal = (dia: string, hora: string) =>
  new Date(`${dia}T${hora.length === 5 ? `${hora}:00` : hora}-03:00`).toISOString();

const CICLOS_INJ: Partial<Record<TipoRegistro, number>> = { inj_boa2: 2 };

export function contaDoExemplo(r: RegistroExemplo): { placas: number; ciclos: number } {
  const ehInj = r.tipo.startsWith("inj_");
  const placas =
    r.placas ??
    (r.tipo === "inj_boa2" || r.tipo === "inj_boa1" || r.tipo === "mon_placa"
      ? r.quantidade
      : r.tipo === "tes_pacote"
        ? r.quantidade * 10
        : 0);
  const ciclos = r.ciclos ?? (ehInj ? r.quantidade * (CICLOS_INJ[r.tipo] ?? 1) : 0);
  return { placas, ciclos };
}

// ---------------------------------------------------------------------------
// Injetora
// ---------------------------------------------------------------------------

/** Hoje nos quadros da Injetora e do Teste: 09/11 às 23:00 (dia já fechado). */
export const AGORA_INJ_TES = instanteLocal("2026-11-09", "23:00");

const diaInjetora = (
  dia: string,
  inicio: string,
  fim: string,
  paradoMin: number,
  porMedida: Record<number, { boas: number; perdas: number; vazios: number }>,
): DiaExemplo => {
  const registros: RegistroExemplo[] = [];
  for (const [m, p] of Object.entries(porMedida)) {
    const medida = Number(m);
    registros.push({ tipo: "inj_boa2", quantidade: p.boas, medida });
    if (p.vazios) registros.push({ tipo: "inj_vazio", quantidade: p.vazios, medida });
    const metade = Math.floor(p.perdas / 2);
    if (metade) registros.push({ tipo: "inj_perda_cab_meio", quantidade: metade, medida });
    if (p.perdas - metade) registros.push({ tipo: "inj_perda_can_total", quantidade: p.perdas - metade, medida });
  }
  const pausaFim = `10:${String(paradoMin).padStart(2, "0")}`;
  return {
    dia,
    inicio,
    fim,
    origem: "tablet",
    tablet: "Tablet Injetora",
    pausas: [{ inicio: "10:00", fim: pausaFim, planejada: false }],
    registros,
  };
};

export const DIAS_INJETORA: DiaExemplo[] = [
  diaInjetora("2026-11-09", "07:09:59", "17:51", 7, {
    2: { boas: 28, perdas: 3, vazios: 3 },
    3: { boas: 248, perdas: 3, vazios: 3 },
  }),
  diaInjetora("2026-11-06", "07:00", "17:30", 13, { 3: { boas: 270, perdas: 9, vazios: 6 } }),
  diaInjetora("2026-11-05", "07:00", "17:30", 12, { 3: { boas: 265, perdas: 8, vazios: 6 } }),
  diaInjetora("2026-11-04", "07:00", "17:20", 15, {
    3: { boas: 225, perdas: 10, vazios: 6 },
    4: { boas: 55, perdas: 0, vazios: 0 },
  }),
  diaInjetora("2026-11-03", "07:00", "17:35", 13, { 3: { boas: 255, perdas: 7, vazios: 6 } }),
];

/** Hoje em andamento na Injetora (10/11, 07:05 até 10:00). */
export const AGORA_INJ_HOJE = instanteLocal("2026-11-10", "10:00");
export const HOJE_INJETORA: DiaExemplo = {
  dia: "2026-11-10",
  inicio: "07:05",
  fim: null,
  origem: "tablet",
  tablet: "Tablet Injetora",
  pausas: [{ inicio: "08:30", fim: "08:35", planejada: false }],
  registros: [
    { tipo: "inj_boa2", quantidade: 80, medida: 3 },
    { tipo: "inj_perda_can_meio", quantidade: 2, medida: 3 },
  ],
};

// ---------------------------------------------------------------------------
// Teste & Embalagem
// ---------------------------------------------------------------------------

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const emMin = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

type DiaTesteDoQuadro = {
  dia: string;
  ini: string;
  fim: string | null;
  /** Minutos produtivos e parados do quadro. */
  min: number;
  parado: number;
  testadas: number;
  /** Pacotes (de 10) por medida. */
  por: Record<number, number>;
  can: number;
  cab: number;
};

const diaTeste = (d: DiaTesteDoQuadro): DiaExemplo => {
  const pacotes = Object.values(d.por).reduce((s, p) => s + p, 0);
  if (d.testadas - pacotes * 10 !== d.can + d.cab) throw new Error(`exemplo do Teste não fecha em ${d.dia}`);
  const fim = d.fim;
  const pausas: PausaExemplo[] = [];
  if (fim) {
    const refeicao = emMin(fim) - emMin(d.ini) - d.min - d.parado;
    if (refeicao > 0) pausas.push({ inicio: "11:30", fim: hhmm(690 + refeicao), planejada: true });
    pausas.push({ inicio: "14:00", fim: hhmm(840 + d.parado), planejada: false });
  } else {
    pausas.push({ inicio: hhmm(emMin(d.ini) + 50), fim: hhmm(emMin(d.ini) + 50 + d.parado), planejada: false });
  }
  const medidas = Object.keys(d.por).map(Number);
  const principal = medidas.includes(3) ? 3 : medidas[0];
  return {
    dia: d.dia,
    inicio: d.ini,
    fim,
    origem: "tablet",
    tablet: "Tablet Teste",
    pausas,
    registros: [
      ...medidas.map((m) => ({ tipo: "tes_pacote" as const, quantidade: d.por[m], medida: m })),
      { tipo: "tes_defeito_caninho", quantidade: d.can, medida: principal },
      { tipo: "tes_defeito_cabecote", quantidade: d.cab, medida: principal },
    ],
  };
};

/** Os 5 dias de "7 dias" do quadro (03 a 09/11). */
const QUADRO_TESTE: DiaTesteDoQuadro[] = [
  { dia: "2026-11-09", ini: "07:14", fim: "16:45", min: 457, parado: 38, testadas: 343, por: { 2: 6, 3: 15, 4: 6 }, can: 41, cab: 32 },
  { dia: "2026-11-06", ini: "07:17", fim: "16:41", min: 460, parado: 52, testadas: 270, por: { 2: 5, 3: 13, 4: 5 }, can: 22, cab: 18 },
  { dia: "2026-11-05", ini: "07:16", fim: "16:33", min: 436, parado: 41, testadas: 288, por: { 3: 17, 4: 8 }, can: 20, cab: 18 },
  { dia: "2026-11-04", ini: "06:27", fim: "17:53", min: 506, parado: 47, testadas: 367, por: { 3: 33 }, can: 21, cab: 16 },
  { dia: "2026-11-03", ini: "06:55", fim: "17:56", min: 563, parado: 42, testadas: 394, por: { 3: 36 }, can: 19, cab: 15 },
];
export const DIAS_TESTE: DiaExemplo[] = QUADRO_TESTE.map(diaTeste);

/** 02/11 (entra em "Este mês" e "30 dias"). */
export const DIA_TESTE_02 = diaTeste({
  dia: "2026-11-02", ini: "07:05", fim: "16:50", min: 470, parado: 35, testadas: 331, por: { 3: 20, 4: 9 }, can: 23, cab: 18,
});

/** Os 14 dias de outubro do quadro (13 a 30/10), pela mesma fórmula do script. */
export const DIAS_TESTE_OUTUBRO: DiaExemplo[] = [
  "2026-10-30", "2026-10-29", "2026-10-28", "2026-10-27", "2026-10-26", "2026-10-23", "2026-10-22",
  "2026-10-21", "2026-10-20", "2026-10-19", "2026-10-16", "2026-10-15", "2026-10-14", "2026-10-13",
].map((dia, i) => {
  const pac = 24 + ((i * 7) % 11);
  const def = 26 + ((i * 13) % 31);
  const can = Math.round(def * 0.55);
  const p4 = i % 3 === 0 ? 6 : 0;
  const por: Record<number, number> = { 3: pac - p4 };
  if (p4) por[4] = p4;
  const ini = `07:0${i % 9}`;
  const min = 440 + ((i * 17) % 90);
  const parado = 30 + ((i * 11) % 30);
  return diaTeste({ dia, ini, fim: hhmm(emMin(ini) + min + parado + 60), min, parado, testadas: pac * 10 + def, por, can, cab: def - can });
});

/** Hoje em andamento no Teste (10/11, 07:10 até 09:27: 2h11 produtivas e 6 min parado). */
export const AGORA_TES_HOJE = instanteLocal("2026-11-10", "09:27");
export const HOJE_TESTE = diaTeste({
  dia: "2026-11-10", ini: "07:10", fim: null, min: 131, parado: 6, testadas: 96, por: { 3: 8 }, can: 9, cab: 7,
});

// ---------------------------------------------------------------------------
// Montagem
// ---------------------------------------------------------------------------

/** Hoje na Montagem: 10/11 às 09:21 (2h21 desde as 07:00). */
export const AGORA_MON = instanteLocal("2026-11-10", "09:21");

export const DIAS_MONTAGEM: DiaExemplo[] = [
  {
    dia: "2026-11-10",
    inicio: "07:00",
    fim: null,
    origem: "tablet",
    tablet: "Tablet Montagem",
    registros: [
      { tipo: "mon_placa", quantidade: 31, medida: 2, operadora: "Helena", mesa: 1, origem: "esp32" },
      { tipo: "mon_placa", quantidade: 21, medida: 3, operadora: "Helena", mesa: 2, origem: "esp32" },
      { tipo: "mon_placa", quantidade: 44, medida: 3, operadora: "Maiara", mesa: 3 },
      { tipo: "mon_placa", quantidade: 31, medida: 3, operadora: "Maria", mesa: 4 },
    ],
  },
  { dia: "2026-11-06", inicio: null, fim: "06:58", origem: "tablet", tablet: "Tablet Montagem", fechadaComZero: true, registros: [] },
  {
    dia: "2026-11-05",
    inicio: null,
    fim: "18:00",
    origem: "rh",
    semHorario: true,
    operadorasInformadas: 3,
    registros: [{ tipo: "mon_placa", quantidade: 342, medida: 3, origem: "rh", em: "18:00" }],
  },
];

// ---------------------------------------------------------------------------
// Para a galeria: os dias viram as linhas das views
// ---------------------------------------------------------------------------

export const META_EXEMPLO = { placasDia: 270, vigenteDe: "2026-11-01" };

/** `DadosDoHistorico` dos dias de exemplo, como a leitura do banco devolveria. */
export function dadosDoExemplo(
  setorId: SetorId,
  dias: readonly DiaExemplo[],
  janela: { de: string; ate: string; agora: string; hoje: string },
): DadosDoHistorico {
  const dentro = dias.filter((d) => d.dia >= janela.de && d.dia <= janela.ate);
  const producao = new Map<string, DadosDoHistorico["producao"][number]>();
  const montagem = new Map<string, DadosDoHistorico["montagem"][number]>();
  const origens = new Map<string, DadosDoHistorico["origens"][number]>();
  for (const d of dentro) {
    for (const r of d.registros) {
      const em = instanteLocal(d.dia, r.em ?? d.inicio ?? "12:00");
      const { placas, ciclos } = contaDoExemplo(r);
      const medidaId = idDaMedida(r.medida);
      const chave = `${d.dia}:${medidaId}:${r.tipo}`;
      const p = producao.get(chave) ?? {
        dia: d.dia, medidaId, tipo: r.tipo, quantidade: 0, placas: 0, ciclos: 0, primeiroEm: em, ultimoEm: em,
      };
      p.quantidade += r.quantidade;
      p.placas += placas;
      p.ciclos += ciclos;
      producao.set(chave, p);
      const origem = r.origem ?? d.origem;
      const tabletNome = origem === "tablet" ? (d.tablet ?? null) : null;
      origens.set(`${d.dia}:${origem}:${tabletNome}`, { dia: d.dia, origem, tabletNome });
      if (setorId === "mon") {
        const chaveMon = `${d.dia}:${r.operadora}:${r.mesa}:${medidaId}`;
        const m = montagem.get(chaveMon) ?? {
          dia: d.dia,
          operadoraId: r.operadora ? `op-${r.operadora}` : null,
          operadoraNome: r.operadora ?? null,
          mesaNumero: r.mesa ?? null,
          medidaId,
          placas: 0,
        };
        m.placas += placas;
        montagem.set(chaveMon, m);
      }
    }
  }
  return {
    setorId,
    de: janela.de,
    ate: janela.ate,
    hoje: janela.hoje,
    agora: janela.agora,
    medidas: MEDIDAS_EXEMPLO,
    producao: [...producao.values()],
    jornadas: dentro.map((d) => ({
      dia: d.dia,
      abertaEm: d.inicio ? instanteLocal(d.dia, d.inicio) : null,
      fechadaEm: d.fim ? instanteLocal(d.dia, d.fim) : null,
      fechadaComZero: d.fechadaComZero ?? false,
      revisadaEm: null,
      origem: d.origem,
      semHorario: d.semHorario ?? false,
      operadorasInformadas: d.operadorasInformadas ?? null,
      tabletNome: d.fechadaComZero ? (d.tablet ?? null) : null,
    })),
    pausas: dentro.flatMap((d) =>
      (d.pausas ?? []).map((p) => ({
        dia: d.dia,
        inicio: instanteLocal(d.dia, p.inicio),
        fim: instanteLocal(d.dia, p.fim),
        planejada: p.planejada,
      })),
    ),
    origens: [...origens.values()],
    montagem: [...montagem.values()],
    metas: [{ setorId, ...META_EXEMPLO }],
  };
}

/** Janela de um período terminando em `hoje` (para a galeria). */
export const janelaDe = (de: number, hoje: string, agora: string) => ({ de: somarDias(hoje, de), ate: hoje, hoje, agora });
