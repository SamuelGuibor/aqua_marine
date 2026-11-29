// Estados da tela do Teste & Embalagem na galeria (SCRUM-56, 57 e 59), com os números do quadro Tela-Teste-TabletH:
// terça 03/11, 09:21, pacote atual de 3 m com 30 pacotes de 10 placas, 1 defeito de caninho e 25 de cabeçote,
// turno desde 07:10 (2h 11min); meta 270 → 300 / 270, 111%, Acima +30, Aprovação 92,0%, % perda 8,0%, 450 m².
// Estoque de 3 m: 384 pacotes; nenhuma OP aberta.
import type { VistaTesteDeExemploProps } from "@/components/vistas/VistaTeste";
import type { EstadoDe } from "@/lib/telas/registro";

import { estadoDeExemplo, hora, idExemplo, type LinhaExemplo, MEDIDA, registro } from "./estado-setor";

const FIXOS = { dataFixa: "Terça, 03/11", horaFixa: "09:21", agoraFixo: hora("09:21") } as const;

const LOTE_1 = idExemplo(11);
const LOTE_2 = idExemplo(12);

const LINHAS_DO_QUADRO: LinhaExemplo[] = [
  { tipo: "tes_pacote", quantidade: 30, placas: 300 },
  { tipo: "tes_defeito_caninho", quantidade: 1 },
  { tipo: "tes_defeito_cabecote", quantidade: 25 },
];

const ESTOQUE = (pacotes3m: number, ops = 0) => ({
  porMedida: [
    { medidaId: MEDIDA.m2, pacotes: null },
    { medidaId: MEDIDA.m3, pacotes: pacotes3m },
    { medidaId: MEDIDA.m4, pacotes: 52 },
    { medidaId: MEDIDA.m5, pacotes: null },
  ],
  opsAbertas: ops,
});

const ULTIMOS_DO_LOTE_1 = [
  registro(111, { tipo: "tes_pacote", medidaId: MEDIDA.m3, loteId: LOTE_1, ocorridoEm: hora("09:20:41"), placas: 10 }),
  registro(112, { tipo: "tes_defeito_cabecote", medidaId: MEDIDA.m3, loteId: LOTE_1, ocorridoEm: hora("09:19:05") }),
  registro(113, { tipo: "tes_pacote", medidaId: MEDIDA.m3, loteId: LOTE_1, ocorridoEm: hora("09:16:30"), placas: 10 }),
];

const padrao = estadoDeExemplo({
  setorId: "tes",
  agora: hora("09:21"),
  situacao: "rodando",
  primeiroEm: hora("07:10"),
  lote: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, abertoEm: hora("07:10"), linhas: LINHAS_DO_QUADRO },
  ultimos: ULTIMOS_DO_LOTE_1,
  estoque: ESTOQUE(384),
});

// Pausas (SCRUM-60 e 61, Tela-Teste-TabletH-Pausa): último toque às 09:05 e, às 09:21, 16 min sem contar
// (limite 15): o aviso automático abre sozinho.
const ULTIMOS_PARADA = [
  registro(161, { tipo: "tes_pacote", medidaId: MEDIDA.m3, loteId: LOTE_1, ocorridoEm: hora("09:05"), placas: 10 }),
];

const baseDaPausa = {
  setorId: "tes",
  agora: hora("09:21"),
  primeiroEm: hora("07:10"),
  lote: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, abertoEm: hora("07:10"), linhas: LINHAS_DO_QUADRO },
  ultimos: ULTIMOS_PARADA,
  estoque: ESTOQUE(384),
} as const;

export const teste: Record<EstadoDe<"teste">, VistaTesteDeExemploProps> = {
  padrao: { estado: padrao, ...FIXOS },
  // Tocar em 4 m com o pacote de 3 m aberto (Tela-Teste-TabletH-Lote).
  confirmacao: { estado: padrao, confirmacaoInicial: MEDIDA.m4, ...FIXOS },
  // Logo depois de "Fechar e começar 4 m": pacote atual zerado em 4 m; o dia mantém a soma; Estoque 4 m.
  "novo-pacote": {
    estado: estadoDeExemplo({
      setorId: "tes",
      agora: hora("09:21"),
      situacao: "rodando",
      primeiroEm: hora("07:10"),
      fechados: [{ medidaId: MEDIDA.m3, linhas: LINHAS_DO_QUADRO }],
      lote: { id: LOTE_2, medidaId: MEDIDA.m4, sequencia: 2, abertoEm: hora("09:21"), linhas: [] },
      loteAnterior: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, fechadoEm: hora("09:21"), motivo: "troca_medida" },
      ultimos: ULTIMOS_DO_LOTE_1,
      estoque: ESTOQUE(384),
    }),
    ...FIXOS,
  },
  // 2º pacote atual (4 m) com pacotes de 8 e uma OP aberta: Placas/pacote do dia 9,9.
  "meta-batida": {
    estado: estadoDeExemplo({
      setorId: "tes",
      agora: hora("15:36"),
      situacao: "rodando",
      primeiroEm: hora("07:10"),
      fechados: [{ medidaId: MEDIDA.m3, linhas: LINHAS_DO_QUADRO }],
      lote: {
        id: LOTE_2,
        medidaId: MEDIDA.m4,
        sequencia: 2,
        abertoEm: hora("12:40"),
        linhas: [
          { tipo: "tes_pacote", quantidade: 5, placas: 46 },
          { tipo: "tes_defeito_caninho", quantidade: 1 },
        ],
      },
      loteAnterior: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, fechadoEm: hora("12:40"), motivo: "troca_medida" },
      ultimos: [
        registro(121, { tipo: "tes_pacote", medidaId: MEDIDA.m4, loteId: LOTE_2, ocorridoEm: hora("15:35:02"), placas: 8 }),
      ],
      estoque: ESTOQUE(384, 1),
    }),
    dataFixa: "Terça, 03/11",
    horaFixa: "15:36",
    agoraFixo: hora("15:36"),
  },
  // Abaixo da meta e Aprovação abaixo de 90% (âmbar); o último foi um −1 (sem Desfazer); 3 OP abertas.
  "abaixo-da-meta": {
    estado: estadoDeExemplo({
      setorId: "tes",
      agora: hora("09:21"),
      situacao: "rodando",
      primeiroEm: hora("07:10"),
      lote: {
        id: LOTE_1,
        medidaId: MEDIDA.m3,
        sequencia: 1,
        abertoEm: hora("07:10"),
        linhas: [
          { tipo: "tes_pacote", quantidade: 12, placas: 120 },
          { tipo: "tes_defeito_caninho", quantidade: 6 },
          { tipo: "tes_defeito_cabecote", quantidade: 9 },
        ],
      },
      ultimos: [
        registro(131, {
          tipo: "tes_pacote",
          medidaId: MEDIDA.m3,
          loteId: LOTE_1,
          ocorridoEm: hora("09:20:58"),
          quantidade: -1,
          placas: -10,
          estornaId: idExemplo(132),
        }),
        registro(132, { tipo: "tes_pacote", medidaId: MEDIDA.m3, loteId: LOTE_1, ocorridoEm: hora("09:20:41"), placas: 10 }),
      ],
      estoque: ESTOQUE(96, 3),
    }),
    ...FIXOS,
  },
  "sem-registro": {
    estado: estadoDeExemplo({
      setorId: "tes",
      agora: hora("07:05"),
      situacao: "sem_producao",
      primeiroEm: null,
      lote: null,
      estoque: ESTOQUE(384),
    }),
    dataFixa: "Terça, 03/11",
    horaFixa: "07:05",
    agoraFixo: hora("07:05"),
  },
  // Segurou "Fechar dia…" sem nenhum registro no dia: pede "Fechar o dia com zero?".
  "fechar-zero": {
    estado: estadoDeExemplo({
      setorId: "tes",
      agora: hora("17:05"),
      situacao: "sem_producao",
      primeiroEm: null,
      lote: null,
      estoque: ESTOQUE(384),
    }),
    confirmandoZeroInicial: true,
    dataFixa: "Terça, 03/11",
    horaFixa: "17:05",
    agoraFixo: hora("17:05"),
  },
  // Placas por pacote deste aparelho fora do padrão (10): nota âmbar "fora do padrão (10)".
  "placas-8": { estado: padrao, placasPorPacoteInicial: 8, ...FIXOS },
  // No mínimo (1): −1 desabilitado.
  "placas-1": { estado: padrao, placasPorPacoteInicial: 1, ...FIXOS },
  // No máximo (30): +1 desabilitado.
  "placas-30": { estado: padrao, placasPorPacoteInicial: 30, ...FIXOS },
  "dia-fechado": {
    estado: estadoDeExemplo({
      setorId: "tes",
      agora: hora("17:10"),
      situacao: "fechado",
      primeiroEm: hora("07:10"),
      fechadaEm: hora("17:02"),
      fechados: [{ medidaId: MEDIDA.m3, linhas: LINHAS_DO_QUADRO }],
      lote: null,
      loteAnterior: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, fechadoEm: hora("17:02"), motivo: "fim_do_dia" },
      ultimos: ULTIMOS_DO_LOTE_1,
      estoque: ESTOQUE(384),
    }),
    dataFixa: "Terça, 03/11",
    horaFixa: "17:10",
    agoraFixo: hora("17:10"),
  },
  // Sessão de RH/Admin: registro desabilitado e o azulejo de OP vira link para /rh/pedidos.
  "so-leitura": {
    estado: estadoDeExemplo({
      setorId: "tes",
      agora: hora("09:21"),
      situacao: "rodando",
      primeiroEm: hora("07:10"),
      lote: { id: LOTE_1, medidaId: MEDIDA.m3, sequencia: 1, abertoEm: hora("07:10"), linhas: LINHAS_DO_QUADRO },
      ultimos: ULTIMOS_DO_LOTE_1,
      estoque: ESTOQUE(384, 2),
    }),
    somenteLeitura: true,
    ...FIXOS,
  },
  limite: {
    estado: estadoDeExemplo({
      setorId: "tes",
      agora: hora("23:50"),
      situacao: "rodando",
      primeiroEm: hora("00:10"),
      fechados: [
        { medidaId: MEDIDA.m2, linhas: [{ tipo: "tes_pacote", quantidade: 410, placas: 4_100 }] },
        { medidaId: MEDIDA.m4, linhas: [{ tipo: "tes_pacote", quantidade: 380, placas: 3_420 }] },
      ],
      lote: {
        id: LOTE_2,
        medidaId: MEDIDA.m5,
        sequencia: 3,
        abertoEm: hora("16:00"),
        linhas: [
          { tipo: "tes_pacote", quantidade: 1_248, placas: 12_480 },
          { tipo: "tes_defeito_caninho", quantidade: 1_037 },
          { tipo: "tes_defeito_cabecote", quantidade: 2_115 },
        ],
      },
      loteAnterior: { id: LOTE_1, medidaId: MEDIDA.m4, sequencia: 2, fechadoEm: hora("16:00"), motivo: "troca_medida" },
      ultimos: [
        registro(141, { tipo: "tes_pacote", medidaId: MEDIDA.m5, loteId: LOTE_2, ocorridoEm: hora("23:49:59"), placas: 30 }),
      ],
      estoque: {
        porMedida: [
          { medidaId: MEDIDA.m2, pacotes: 12_840 },
          { medidaId: MEDIDA.m3, pacotes: 9_384 },
          { medidaId: MEDIDA.m4, pacotes: 7_052 },
          { medidaId: MEDIDA.m5, pacotes: 10_221 },
        ],
        opsAbertas: 128,
      },
    }),
    dataFixa: "Terça, 03/11",
    horaFixa: "23:50",
    agoraFixo: hora("23:50"),
  },
  // Aviso automático aberto: "O Teste & Embalagem está parado há 16 min", "Nada registrado desde 09:05".
  pausa: { estado: estadoDeExemplo({ ...baseDaPausa, situacao: "parado_sem_motivo" }), ...FIXOS },
  // Pausado em Manutenção › Compressor / ar desde 09:05: faixa amarela e Retomar.
  pausado: {
    estado: estadoDeExemplo({
      ...baseDaPausa,
      situacao: "pausado",
      parada: {
        tipo: "pausado",
        id: idExemplo(960),
        categoria: "Manutenção",
        motivo: "Compressor / ar",
        desde: hora("09:05"),
        planejada: false,
      },
      paradoMin: 16,
    }),
    ...FIXOS,
  },
};
