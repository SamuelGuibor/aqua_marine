// O que o botão ESP32 manda (SCRUM-88; o firmware é o do SCRUM-90, `firmware/botao-esp32/`).
// O lote é uma lista; um item fora do formato é respondido como `invalido` sem travar os outros
// (senão um pulso ruim ficaria no começo da fila do aparelho para sempre).
import { z } from "zod";

/** Pulsos por chamada. O firmware manda de 25 em 25. */
export const PULSOS_POR_CHAMADA = 100;

/** Atraso máximo aceito: 7 dias guardado no botão (queda de energia apaga a fila antes disso). */
export const ATRASO_MAXIMO_MS = 7 * 24 * 60 * 60_000;

export const pulso = z.object({
  /** Número de 32 bits sem sinal sorteado a cada ligação do ESP32. */
  boot_id: z.number().int().min(0).max(0xffff_ffff),
  /** Contador do aparelho desde a ligação. */
  seq: z.number().int().min(0).max(0x7fff_ffff),
  /** Tempo entre o aperto e este envio, medido no aparelho. */
  atraso_ms: z.number().int().min(0).max(ATRASO_MAXIMO_MS),
  /** Opcional: tempo desde o aperto anterior desta ligação, medido no aparelho (limite de 300 ms). */
  desde_anterior_ms: z.number().int().min(0).nullish(),
});

export type Pulso = z.infer<typeof pulso>;

export const lotePulsos = z.array(z.unknown()).min(1).max(PULSOS_POR_CHAMADA);

export const heartbeat = z.object({
  /** Versão do firmware. */
  firmware: z.string().trim().min(1).max(40).optional(),
  /** Força do sinal do Wi-Fi em dBm. */
  rssi: z.number().int().min(-127).max(0).optional(),
});

export type Heartbeat = z.infer<typeof heartbeat>;

export type ResultadoDoPulso =
  | "contou"
  | "mesa_pendente"
  | "duplicado"
  | "rapido_demais"
  /** Apertado enquanto o botão estava desativado: não conta. */
  | "botao_inativo"
  | "invalido";

export type RespostaPulsos = {
  ok: true;
  agoraServidor: string;
  /** Na ordem em que os pulsos chegaram. `invalido` sem `boot_id`/`seq` legíveis vem com `null`. */
  resultados: { boot_id: number | null; seq: number | null; resultado: ResultadoDoPulso }[];
};

export type RespostaHeartbeat = {
  ok: true;
  agoraServidor: string;
  botao: { nome: string; mesa: number | null; mesaPronta: boolean };
};
