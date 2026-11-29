// Estados da Montagem (SCRUM-54) na galeria, com os números do quadro Tela-Montagem-TabletH e do CA3:
// Helena mesa 1 de 2 m = 31 e mesa 2 de 3 m = 21; Maiara mesa 3 de 3 m = 44; Maria mesa 4 de 3 m = 31; mesas 5 e 6
// sem configuração; meta 270 → total 127, 47%, faltam 143, área 175 m², ritmo 54/h, bate a meta 12:00.
// O dia começa às 07:00 e "agora" é 09:21 (Terça, 10/11): 2h21 de produção. `estadoDeExemplo` também serve às Mesas.
import { catalogoDeExemplo } from "./pausas";
import type { ExemploMontagem } from "@/components/vistas/VistaMontagem";
import type { EstadoDoSetor, MesaDoSetor, ProducaoDaMontagem } from "@/lib/consultas/setor";
import type { EstadoDe } from "@/lib/telas/registro";

const DIA = "2026-11-10";

/** Hora da fábrica (UTC−3) para ISO: `"09:17:24"` → `2026-11-10T12:17:24.000Z`. */
export function hora(hhmmss: string): string {
  const [h, m, s = "0"] = hhmmss.split(":");
  return new Date(Date.UTC(2026, 10, 10, Number(h) + 3, Number(m), Number(s))).toISOString();
}

const MEDIDAS = [2, 3, 4, 5].map((metros, i) => ({ id: i + 1, comprimentoM: metros, areaM2: metros * 0.5, ordem: i + 1 }));
const medidaId = (metros: number) => MEDIDAS.find((m) => m.comprimentoM === metros)!.id;

const doisDigitos = (n: number) => String(n).padStart(2, "0");
export const idDaMesa = (n: number) => `00000000-0000-4000-8000-0000000000${doisDigitos(n)}`;
export const idDaOperadora = (nome: string) =>
  `00000000-0000-4000-9000-${[...nome]
    .reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 2 ** 48, 7)
    .toString(16)
    .padStart(12, "0")}`;

export type MesaDeExemplo = {
  numero: number;
  operadora?: string;
  metros?: number;
  /** Placas de hoje com a operadora atual. */
  placas?: number;
  /** `HH:MM:SS` do último toque de hoje. */
  pulso?: string;
  botaoPorta?: number;
};

export type OpcoesDeExemplo = {
  mesas: readonly MesaDeExemplo[];
  /** Operadoras ativas (as das mesas entram sozinhas). */
  operadoras?: readonly string[];
  meta?: number;
  /** Placas de hoje de quem já não está na mesa (troca de operadora, operadora removida). */
  outrasPlacas?: readonly { operadora: string; mesa: number; metros: number; placas: number }[];
  /** `HH:MM` do primeiro registro; sem placas no dia, nada. */
  inicio?: string;
  agora?: string;
  fechadoAs?: string;
};

/** Um `EstadoDoSetor` da Montagem montado a partir das mesas do exemplo. */
export function estadoDeExemplo({
  mesas,
  operadoras = [],
  meta = 270,
  outrasPlacas = [],
  inicio = "07:00",
  agora = "09:21:30",
  fechadoAs,
}: OpcoesDeExemplo): EstadoDoSetor {
  const nomes = [...new Set([...operadoras, ...mesas.flatMap((m) => (m.operadora ? [m.operadora] : []))])].toSorted(
    (a, b) => a.localeCompare(b, "pt-BR"),
  );
  const linhasMesa: MesaDoSetor[] = mesas.map((m) => ({
    id: idDaMesa(m.numero),
    numero: m.numero,
    operadoraId: m.operadora ? idDaOperadora(m.operadora) : null,
    operadoraNome: m.operadora ?? null,
    medidaId: m.metros ? medidaId(m.metros) : null,
    quantidade: m.placas ?? 0,
    quantidadeOperadora: m.placas ?? 0,
    ultimoEm: m.pulso ? hora(m.pulso) : null,
    temBotao: m.botaoPorta !== undefined,
    botaoPorta: m.botaoPorta ?? null,
  }));
  const producao: ProducaoDaMontagem[] = [
    ...mesas
      .filter((m) => m.operadora && m.metros && (m.placas ?? 0) > 0)
      .map((m) => ({
        mesaId: idDaMesa(m.numero),
        operadoraId: idDaOperadora(m.operadora!),
        operadoraNome: m.operadora!,
        medidaId: medidaId(m.metros!),
        placas: m.placas!,
        ultimoEm: hora(m.pulso ?? agora),
      })),
    ...outrasPlacas.map((o) => ({
      mesaId: idDaMesa(o.mesa),
      operadoraId: idDaOperadora(o.operadora),
      operadoraNome: o.operadora,
      medidaId: medidaId(o.metros),
      placas: o.placas,
      ultimoEm: hora(inicio),
    })),
  ];
  for (const o of outrasPlacas) {
    const mesa = linhasMesa.find((m) => m.numero === o.mesa);
    if (mesa) mesa.quantidade += o.placas;
  }
  const total = producao.reduce((s, l) => s + l.placas, 0);
  const pulsos = linhasMesa.flatMap((m) => (m.ultimoEm ? [m.ultimoEm] : [])).toSorted();

  return {
    setorId: "mon",
    nome: "Montagem",
    dia: DIA,
    versao: `${DIA}:42`,
    atualizadoEm: hora(agora),
    situacao: fechadoAs ? "fechado" : total > 0 ? "rodando" : "sem_producao",
    parada: null,
    atividade: {
      ultimoRegistroEm: pulsos.at(-1) ?? null,
      ultimaAtividadeEm: pulsos.at(-1) ?? null,
      minutosLimite: 15,
    },
    tempos: total > 0 ? { refeicaoMin: 0, paradoMin: 0, ativoMin: 0 } : null,
    config: {
      setorId: "mon",
      meta,
      minutosAvisoParada: 15,
      placasPorPacote: { padrao: null, min: null, max: null },
      inicioJornada: null,
      fechamentoAutomatico: null,
      medidas: MEDIDAS,
      pausas: catalogoDeExemplo("mon"),
    },
    jornada:
      total > 0
        ? {
            id: "00000000-0000-4000-a000-000000000001",
            abertaEm: hora(inicio),
            fechadaEm: fechadoAs ? hora(fechadoAs) : null,
            fechamento: fechadoAs ? "manual" : null,
            fechadaComZero: false,
            semHorario: false,
          }
        : null,
    lote: null,
    lotesHoje: 0,
    loteAnterior: null,
    totais: {
      valor: total,
      porTipo: total > 0 ? [{ tipo: "mon_placa", quantidade: total, placas: total, ciclos: 0 }] : [],
      porTipoEMedida: [],
      primeiroEm: total > 0 ? hora(inicio) : null,
      ultimoEm: pulsos.at(-1) ?? null,
    },
    ultimosRegistros: [],
    mesas: linhasMesa,
    operadoras: nomes.map((nome) => ({
      id: idDaOperadora(nome),
      nome,
      mesas: mesas.filter((m) => m.operadora === nome).map((m) => m.numero),
    })),
    producaoMontagem: producao,
    estoque: null,
  };
}

/** As 6 mesas do quadro. */
export const MESAS_DO_QUADRO: readonly MesaDeExemplo[] = [
  { numero: 1, operadora: "Helena", metros: 2, placas: 31, pulso: "09:17:24" },
  { numero: 2, operadora: "Helena", metros: 3, placas: 21, pulso: "07:51:53" },
  { numero: 3, operadora: "Maiara", metros: 3, placas: 44, pulso: "09:17:07" },
  { numero: 4, operadora: "Maria", metros: 3, placas: 31, pulso: "09:14:17" },
  { numero: 5 },
  { numero: 6 },
];

const BARRA = {
  situacao: "rodando",
  textoSituacao: "Em produção · 2h 21min",
  dataFixa: "Terça, 10/11",
  horaFixa: "09:21",
} as const;

// Pausas (SCRUM-60 e 61, Tela-Montagem-TabletH-Pausa): o último pulso às 09:03 e, às 09:21, 18 min sem contar
// (limite 15): o aviso automático abre sozinho.
const MESAS_PARADAS: readonly MesaDeExemplo[] = MESAS_DO_QUADRO.map((m) =>
  m.pulso ? { ...m, pulso: m.numero === 1 ? "09:03:00" : "08:58:12" } : m,
);

function pausadaDesde0903(): EstadoDoSetor {
  const e = estadoDeExemplo({ mesas: MESAS_PARADAS });
  return {
    ...e,
    situacao: "pausado",
    parada: {
      tipo: "pausado",
      id: "00000000-0000-4000-a000-000000000950",
      categoria: "Falta de material",
      motivo: "Placas da Injetora",
      desde: hora("09:03"),
      planejada: false,
    },
  };
}

export const montagem: Record<EstadoDe<"montagem">, ExemploMontagem> = {
  padrao: { ...BARRA, estado: estadoDeExemplo({ mesas: MESAS_DO_QUADRO }) },
  // Sem quadro: total acima da meta (300 de 270), "Meta batida", anel cheio, sem mesa pendente.
  "meta-batida": {
    ...BARRA,
    textoSituacao: "Em produção · 8h 36min",
    horaFixa: "15:36",
    estado: estadoDeExemplo({
      agora: "15:36",
      mesas: [
        { numero: 1, operadora: "Helena", metros: 2, placas: 92, pulso: "15:35:10" },
        { numero: 2, operadora: "Helena", metros: 3, placas: 58, pulso: "15:30:02" },
        { numero: 3, operadora: "Maiara", metros: 3, placas: 84, pulso: "15:34:41" },
        { numero: 4, operadora: "Maria", metros: 3, placas: 66, pulso: "15:33:18" },
        { numero: 5, operadora: "Maria", metros: 4 },
        { numero: 6, operadora: "Maiara", metros: 5 },
      ],
    }),
  },
  // Sem quadro: nenhuma mesa ativa (caixa tracejada) e as 6 na pílula; "Bate a meta" = "—".
  "sem-mesa": {
    ...BARRA,
    situacao: "sem_producao",
    textoSituacao: undefined,
    estado: estadoDeExemplo({
      mesas: [1, 2, 3, 4, 5, 6].map((numero) => ({ numero })),
      operadoras: ["Helena", "Maiara", "Maria"],
    }),
  },
  // Limite: 4 raias passam da altura do tablet deitado (cada raia tem 150 px no mínimo) e a página rola.
  "quatro-operadoras": {
    ...BARRA,
    estado: estadoDeExemplo({
      mesas: [
        ...MESAS_DO_QUADRO.slice(0, 4),
        { numero: 5, operadora: "Joana Aparecida dos Santos", metros: 4, placas: 12, pulso: "09:20:03" },
        { numero: 6 },
      ],
    }),
  },
  // Helena em 3 mesas (1, 2 e 5): a raia dela tem 3 cartões de mesa.
  "tres-mesas": {
    ...BARRA,
    estado: estadoDeExemplo({
      mesas: [
        ...MESAS_DO_QUADRO.slice(0, 4),
        { numero: 5, operadora: "Helena", metros: 4, placas: 18, pulso: "09:19:40" },
        { numero: 6 },
      ],
    }),
  },
  // Mesas configuradas e nenhuma placa no dia; segurou "Fechar dia…": pede "Fechar o dia com zero?".
  "fechar-zero": {
    ...BARRA,
    situacao: "sem_producao",
    textoSituacao: undefined,
    horaFixa: "17:05",
    confirmandoZeroInicial: true,
    estado: estadoDeExemplo({
      agora: "17:05",
      mesas: MESAS_DO_QUADRO.map(({ numero, operadora, metros }) => ({ numero, operadora, metros })),
    }),
  },
  "dia-fechado": {
    ...BARRA,
    situacao: "fechado",
    textoSituacao: undefined,
    horaFixa: "17:05",
    estado: estadoDeExemplo({ mesas: MESAS_DO_QUADRO, agora: "17:05", fechadoAs: "17:02" }),
  },
  // Senha de RH/Admin sem tablet da Montagem: números à vista; +1, −1 e Fechar dia desabilitados.
  "so-leitura": { ...BARRA, somenteLeitura: true, estado: estadoDeExemplo({ mesas: MESAS_DO_QUADRO }) },
  // Aviso automático aberto: "A Montagem está parada há 18 min", "Nada registrado desde 09:03".
  pausa: { ...BARRA, estado: estadoDeExemplo({ mesas: MESAS_PARADAS }) },
  // Pausado em Falta de material › Placas da Injetora desde 09:03: faixa amarela e Retomar, até 3 raias sem rolar.
  pausado: { ...BARRA, estado: pausadaDesde0903() },
};
