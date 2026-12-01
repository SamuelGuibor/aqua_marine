// Formato do envio da fila do tablet (POST /api/tablet/sync, SCRUM-38, SCRUM-44 e as pausas do SCRUM-47).
// Síntese de dados §5.2. Compartilhado com o cliente (a fila do SCRUM-86 monta os itens com estes tipos):
// sem `next/*` e sem banco.
import { z } from "zod";

import { TIPOS_REGISTRO, type TipoRegistro } from "../dominio/producao";

/** Itens por envio. */
export const MAX_ITENS_POR_ENVIO = 100;

const instante = z.iso.datetime({ offset: true });
const setor = z.enum(["inj", "mon", "tes"]);
const dia = z.iso.date();

export const dadosRegistro = z.object({
  /** Id da linha de `registro_producao`, gerado no aparelho. */
  registroId: z.uuid(),
  tipoRegistro: z.enum(TIPOS_REGISTRO as [TipoRegistro, ...TipoRegistro[]]),
  quantidade: z.union([z.literal(1), z.literal(-1)]),
  natureza: z.enum(["toque", "ajuste"]),
  /** Injetora e Teste: o lote que o aparelho tinha aberto. */
  loteId: z.uuid().optional(),
  medidaId: z.number().int().positive(),
  /** Só Montagem. */
  mesaId: z.uuid().optional(),
  /** Só `tes_pacote`. */
  placasNoPacote: z.number().int().optional(),
});

export const dadosDesfazer = z.object({
  registroId: z.uuid(),
  alvoId: z.uuid(),
});

export const dadosFecharLote = z.object({
  loteId: z.uuid(),
  novoLoteId: z.uuid(),
  novaMedidaId: z.number().int().positive(),
});

/** Troca o tamanho do lote/pacote aberto sem fechar: os toques seguintes entram nele com a medida nova. */
export const dadosMedidaDoLote = z.object({
  loteId: z.uuid(),
  medidaId: z.number().int().positive(),
});

/** Desfaz o "Fechar lote/pacote": reabre `loteId` e descarta `loteAtualId` (o aberto depois dele, ainda vazio). */
export const dadosReabrirLote = z.object({
  loteId: z.uuid(),
  loteAtualId: z.uuid().nullable().optional(),
});

/** Desfaz o "Fechar dia" de hoje. */
export const dadosReabrirJornada = z.object({
  dia,
});

export const dadosFecharJornada = z.object({
  dia,
  confirmouZero: z.boolean().default(false),
});

/** Pausa do setor inteiro (SCRUM-47). `origem`: `operador` (Pausar) ou `aviso_respondido` (aviso de parada). */
export const dadosIniciarPausa = z.object({
  /** Id da linha de `pausa`, gerado no aparelho. */
  pausaId: z.uuid(),
  origem: z.enum(["operador", "aviso_respondido"]),
  categoriaId: z.string().min(1).max(64),
  motivoId: z.uuid().nullable().optional(),
  descricao: z.string().max(500).nullable().optional(),
  /** Só no aviso: quando ele apareceu no aparelho. */
  avisoEm: instante.optional(),
});

export const dadosEncerrarPausa = z.object({
  pausaId: z.uuid(),
});

/** "Não parou" no aviso de parada. */
export const dadosDispensarAviso = z.object({
  avisoId: z.uuid(),
  avisoEm: instante,
  ultimoRegistroEm: instante.nullable().optional(),
});

const base = {
  /** Id do item (UUID v7 do aparelho) = `operacao_tablet.id`. */
  id: z.uuid(),
  /** Ordem local do aparelho. */
  seq: z.number().int().nonnegative(),
  setor,
  /** Hora do toque no relógio do aparelho. */
  ocorridoEm: instante,
};

export const itemFila = z.discriminatedUnion("tipo", [
  z.object({ ...base, tipo: z.literal("registro"), dados: dadosRegistro }),
  z.object({ ...base, tipo: z.literal("registro.desfazer"), dados: dadosDesfazer }),
  z.object({ ...base, tipo: z.literal("lote.fechar"), dados: dadosFecharLote }),
  z.object({ ...base, tipo: z.literal("lote.medida"), dados: dadosMedidaDoLote }),
  z.object({ ...base, tipo: z.literal("lote.reabrir"), dados: dadosReabrirLote }),
  z.object({ ...base, tipo: z.literal("jornada.fechar"), dados: dadosFecharJornada }),
  z.object({ ...base, tipo: z.literal("jornada.reabrir"), dados: dadosReabrirJornada }),
  z.object({ ...base, tipo: z.literal("pausa.iniciar"), dados: dadosIniciarPausa }),
  z.object({ ...base, tipo: z.literal("pausa.encerrar"), dados: dadosEncerrarPausa }),
  z.object({ ...base, tipo: z.literal("aviso.dispensar"), dados: dadosDispensarAviso }),
]);

export type ItemFila = z.infer<typeof itemFila>;
export type TipoItem = ItemFila["tipo"];
export type DadosRegistro = z.infer<typeof dadosRegistro>;

/** Os itens ficam `unknown` aqui: cada um é validado sozinho, e um item ruim não derruba o envio. */
export const envelopeSync = z.object({
  enviadoEm: instante,
  appVersao: z.string().max(64).optional(),
  itens: z.array(z.unknown()).max(MAX_ITENS_POR_ENVIO),
});

export type EnvelopeSync = z.infer<typeof envelopeSync>;

/** Por que um item foi rejeitado (`operacao_tablet.motivo_rejeicao`). */
export type MotivoRejeicao =
  | "dado_invalido"
  | "outro_setor"
  | "tablet_revogado"
  | "depende_de_rejeitada"
  | "sem_saldo"
  | "lote_fechado"
  | "mesa_sem_configuracao"
  | "ja_desfeito"
  | "falta_confirmar_zero"
  /** `pausa.iniciar` com o setor já pausado. */
  | "ja_pausado";

export type ResultadoItem =
  | { id: string; resultado: "aplicada" }
  | { id: string; resultado: "rejeitada"; motivo: MotivoRejeicao };

export type RespostaSync = {
  resultados: ResultadoItem[];
  /** Hora do servidor (ISO), para o aparelho medir o próprio relógio. */
  agoraServidor: string;
  /** `AAAA-MM-DD:versao` do setor, o mesmo de `/api/tablet/estado`. */
  versao: string;
};
