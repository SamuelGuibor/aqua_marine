// Estados da tela da Injetora na galeria (SCRUM-49, 50 e 52), com os números do quadro Tela-Injetora-TabletH:
// terça 03/11, 15:36, lote de 3 m com 240 placas boas, 1 cabeça vazia e 3 perdas, aberto às 07:22 (8h 14min);
// meta 270 → 89%, Faltam 30, Ritmo 29/h, Bate a meta 16:38, Eficiência 98,8%, Ciclos 484, Área 360 m².
// O protótipo erra "Ciclos no início" do 2º lote em diante: aqui é o total de ciclos do dia quando o lote abriu.
import type { VistaInjetoraDeExemploProps } from "@/components/vistas/VistaInjetora";
import type { EstadoDe } from "@/lib/telas/registro";

import { estadoDeExemplo, hora, idExemplo, type LinhaExemplo, MEDIDA, registro } from "./estado-setor";

const FIXOS = { dataFixa: "Terça, 03/11", horaFixa: "15:36", agoraFixo: hora("15:36") } as const;

const LOTE_1 = idExemplo(1);
const LOTE_2 = idExemplo(2);

/** 240 boas de 2 ciclos, 1 vazia e 3 perdas = 484 ciclos. */
const LINHAS_DO_QUADRO: LinhaExemplo[] = [
  { tipo: "inj_boa2", quantidade: 240 },
  { tipo: "inj_vazio", quantidade: 1 },
  { tipo: "inj_perda_cab_meio", quantidade: 1 },
  { tipo: "inj_perda_cab_total", quantidade: 1 },
  { tipo: "inj_perda_can_total", quantidade: 1 },
];

/** Últimos toques do lote 1 (o mais novo primeiro): o Desfazer anda em cadeia por eles. */
const ULTIMOS_DO_LOTE_1 = [
  registro(101, { tipo: "inj_boa2", medidaId: MEDIDA.m3, loteId: LOTE_1, ocorridoEm: hora("15:35:48") }),
  registro(102, { tipo: "inj_perda_can_total", medidaId: MEDIDA.m3, loteId: LOTE_1, ocorridoEm: hora("15:34:10") }),
  registro(103, { tipo: "inj_boa2", medidaId: MEDIDA.m3, loteId: LOTE_1, ocorridoEm: hora("15:33:02") }),
  registro(104, { tipo: "inj_vazio", medidaId: MEDIDA.m3, loteId: LOTE_1, ocorridoEm: hora("15:31:40") }),
];

const padrao = estadoDeExemplo({
  setorId: "inj",
  agora: hora("15:36"),
  situacao: "rodando",
  primeiroEm: hora("07:22"),
  lote: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, abertoEm: hora("07:22"), linhas: LINHAS_DO_QUADRO },
  ultimos: ULTIMOS_DO_LOTE_1,
});

// Pausas (SCRUM-60 e 61, Tela-Injetora-TabletH-Pausa): o último toque às 15:24 e, às 15:36, 12 min sem contar
// (limite 10): o aviso automático abre sozinho.
const ULTIMOS_PARADA = [
  registro(151, { tipo: "inj_boa2", medidaId: MEDIDA.m3, loteId: LOTE_1, ocorridoEm: hora("15:24") }),
  registro(152, { tipo: "inj_boa2", medidaId: MEDIDA.m3, loteId: LOTE_1, ocorridoEm: hora("15:22:40") }),
];

const parada = estadoDeExemplo({
  setorId: "inj",
  agora: hora("15:36"),
  situacao: "parado_sem_motivo",
  primeiroEm: hora("07:22"),
  lote: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, abertoEm: hora("07:22"), linhas: LINHAS_DO_QUADRO },
  ultimos: ULTIMOS_PARADA,
});

/** Pausa aberta desde 15:24 (o aviso respondido é retroativo ao último toque). */
const pausado = (motivo: string) =>
  estadoDeExemplo({
    setorId: "inj",
    agora: hora("15:36"),
    situacao: "pausado",
    primeiroEm: hora("07:22"),
    lote: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, abertoEm: hora("07:22"), linhas: LINHAS_DO_QUADRO },
    ultimos: ULTIMOS_PARADA,
    parada: { tipo: "pausado", id: idExemplo(950), categoria: "Manutenção", motivo, desde: hora("15:24"), planejada: false },
    paradoMin: 12,
  });

export const injetora: Record<EstadoDe<"injetora">, VistaInjetoraDeExemploProps> = {
  padrao: { estado: padrao, ...FIXOS },
  // Tocar em 4 m com o lote de 3 m aberto (Tela-Injetora-TabletH-Lote).
  confirmacao: { estado: padrao, confirmacaoInicial: MEDIDA.m4, ...FIXOS },
  // Logo depois de "Fechar e começar 4 m": lote novo zerado, Ciclos no início 484, Δ 0 (CA5 do SCRUM-50).
  "novo-lote": {
    estado: estadoDeExemplo({
      setorId: "inj",
      agora: hora("15:36"),
      situacao: "rodando",
      primeiroEm: hora("07:22"),
      fechados: [{ medidaId: MEDIDA.m3, linhas: LINHAS_DO_QUADRO }],
      lote: { id: LOTE_2, medidaId: MEDIDA.m4, sequencia: 2, abertoEm: hora("15:36"), linhas: [] },
      loteAnterior: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, fechadoEm: hora("15:36"), motivo: "troca_medida" },
      ultimos: ULTIMOS_DO_LOTE_1,
    }),
    ...FIXOS,
  },
  // 2º lote do dia (4 m) e a meta já batida: Acima +35, "batida", 113%, barra em 100%.
  "meta-batida": {
    estado: estadoDeExemplo({
      setorId: "inj",
      agora: hora("15:36"),
      situacao: "rodando",
      primeiroEm: hora("07:22"),
      fechados: [
        {
          medidaId: MEDIDA.m3,
          linhas: [
            { tipo: "inj_boa2", quantidade: 200 },
            { tipo: "inj_vazio", quantidade: 2 },
            { tipo: "inj_perda_cab_meio", quantidade: 2 },
          ],
        },
      ],
      lote: {
        id: LOTE_2,
        medidaId: MEDIDA.m4,
        sequencia: 2,
        abertoEm: hora("12:10"),
        linhas: [
          { tipo: "inj_boa2", quantidade: 100 },
          { tipo: "inj_boa1", quantidade: 5 },
          { tipo: "inj_perda_can_meio", quantidade: 1 },
        ],
      },
      loteAnterior: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, fechadoEm: hora("12:10"), motivo: "troca_medida" },
      ultimos: [registro(201, { tipo: "inj_boa1", medidaId: MEDIDA.m4, loteId: LOTE_2, ocorridoEm: hora("15:35:12") })],
    }),
    ...FIXOS,
  },
  // Começo do dia: sem lote e sem registro ("—" em Bate a meta e Eficiência, "Nenhum registro ainda").
  "sem-registro": {
    estado: estadoDeExemplo({ setorId: "inj", agora: hora("07:05"), situacao: "sem_producao", primeiroEm: null, lote: null }),
    dataFixa: "Terça, 03/11",
    horaFixa: "07:05",
    agoraFixo: hora("07:05"),
  },
  // Segurou "Fechar dia…" sem nenhum registro no dia: pede "Fechar o dia com zero?".
  "fechar-zero": {
    estado: estadoDeExemplo({ setorId: "inj", agora: hora("17:05"), situacao: "sem_producao", primeiroEm: null, lote: null }),
    confirmandoZeroInicial: true,
    dataFixa: "Terça, 03/11",
    horaFixa: "17:05",
    agoraFixo: hora("17:05"),
  },
  // Segurou "Fechar dia…" às 17:02: o lote fecha com o dia (fim_do_dia) e o botão vira "Dia fechado às 17:02".
  "dia-fechado": {
    estado: estadoDeExemplo({
      setorId: "inj",
      agora: hora("17:10"),
      situacao: "fechado",
      primeiroEm: hora("07:22"),
      fechadaEm: hora("17:02"),
      fechados: [{ medidaId: MEDIDA.m3, linhas: LINHAS_DO_QUADRO }],
      lote: null,
      loteAnterior: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, fechadoEm: hora("17:02"), motivo: "fim_do_dia" },
      ultimos: ULTIMOS_DO_LOTE_1,
    }),
    dataFixa: "Terça, 03/11",
    horaFixa: "17:10",
    agoraFixo: hora("17:10"),
  },
  // Sessão de RH/Admin: os números, com o registro desabilitado.
  "so-leitura": { estado: padrao, somenteLeitura: true, ...FIXOS },
  // O servidor recusou o último −1 (outro aparelho tirou antes).
  recusa: { estado: padrao, aviso: "Não registrado: não há saldo para tirar", ...FIXOS },
  // Números com mais dígitos: 6º lote do dia, 5 m, perto da meia-noite.
  limite: {
    estado: estadoDeExemplo({
      setorId: "inj",
      agora: hora("23:50"),
      situacao: "rodando",
      primeiroEm: hora("00:10"),
      fechados: [
        { medidaId: MEDIDA.m2, linhas: [{ tipo: "inj_boa2", quantidade: 2_480 }, { tipo: "inj_perda_cab_total", quantidade: 120 }] },
        { medidaId: MEDIDA.m3, linhas: [{ tipo: "inj_boa2", quantidade: 3_100 }, { tipo: "inj_vazio", quantidade: 210 }] },
        { medidaId: MEDIDA.m4, linhas: [{ tipo: "inj_boa2", quantidade: 2_900 }, { tipo: "inj_boa1", quantidade: 640 }] },
        { medidaId: MEDIDA.m2, linhas: [{ tipo: "inj_boa2", quantidade: 1_200 }] },
        { medidaId: MEDIDA.m3, linhas: [{ tipo: "inj_perda_can_meio", quantidade: 88 }] },
      ],
      lote: {
        id: LOTE_2,
        medidaId: MEDIDA.m5,
        sequencia: 6,
        abertoEm: hora("14:05"),
        linhas: [
          { tipo: "inj_boa2", quantidade: 12_480 },
          { tipo: "inj_boa1", quantidade: 1_520 },
          { tipo: "inj_vazio", quantidade: 345 },
          { tipo: "inj_perda_cab_meio", quantidade: 312 },
          { tipo: "inj_perda_cab_total", quantidade: 298 },
          { tipo: "inj_perda_can_meio", quantidade: 307 },
          { tipo: "inj_perda_can_total", quantidade: 331 },
        ],
      },
      loteAnterior: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 5, fechadoEm: hora("14:05"), motivo: "troca_medida" },
      ultimos: [
        registro(301, { tipo: "inj_perda_cab_total", medidaId: MEDIDA.m5, loteId: LOTE_2, ocorridoEm: hora("23:49:59") }),
      ],
    }),
    dataFixa: "Terça, 03/11",
    horaFixa: "23:50",
    agoraFixo: hora("23:50"),
  },
  // Aviso automático aberto, nada escolhido: "A Injetora está parada há 12 min", "Nada registrado desde 15:24".
  pausa: { estado: parada, ...FIXOS },
  // "Pausar" no cabeçalho: "Pausar a Injetora", "A pausa começa agora, às 15:36", pílula continua Rodando.
  "pausa-manual": { estado: padrao, pausaManualInicial: true, ...FIXOS },
  // Depois de "Registrar pausa" com Manutenção › Molde: faixa amarela, pílula e Retomar (SCRUM-61 CA1).
  pausado: { estado: pausado("Molde"), ...FIXOS },
  // Motivo longo: a pílula corta com reticências e não empurra Pausar/Histórico (SCRUM-61 CA6).
  "pausado-longo": { estado: pausado("Resistência / aquecimento"), ...FIXOS },
};
