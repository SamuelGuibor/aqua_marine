// O que a tela de Botões ESP32 recebe: a situação calculada com a hora do servidor e as datas em texto, no fuso
// da fábrica. Puro: usado pela página (primeira leitura) e por GET /api/admin/botoes (atualização).
import type { DadosDosBotoes, MesaParaBotao } from "@/lib/consultas/botoes";
import { type SituacaoDoBotao, situacaoDoBotao, textoDoSinal } from "@/lib/dominio/botoes";

import { quandoCurto } from "./formatos";

export type BotaoAdmin = {
  id: string;
  nome: string;
  mesaId: string | null;
  mesaNumero: number | null;
  porta: number | null;
  situacao: SituacaoDoBotao;
  /** "Hoje, 09:49"; `null` = nunca. */
  ultimoSinal: string | null;
  ultimoPulso: string | null;
  firmware: string | null;
  /** "-61 dBm · bom". */
  wifi: string | null;
};

export type PainelDeBotoes = {
  /** Hora do servidor em que os dados foram lidos (ISO). */
  atualizadoEm: string;
  botoes: BotaoAdmin[];
  mesas: MesaParaBotao[];
};

export function painelDeBotoes({ botoes, mesas }: DadosDosBotoes, agora: Date): PainelDeBotoes {
  const quando = (v: Date | null) => (v ? quandoCurto(v, agora) : null);
  return {
    atualizadoEm: agora.toISOString(),
    mesas,
    botoes: botoes.map((b) => ({
      id: b.id,
      nome: b.nome,
      mesaId: b.mesaId,
      mesaNumero: b.mesaNumero,
      porta: b.porta,
      situacao: situacaoDoBotao(b, agora),
      ultimoSinal: quando(b.ultimoHeartbeatEm),
      ultimoPulso: quando(b.ultimoPulsoEm),
      firmware: b.firmware,
      wifi: textoDoSinal(b.rssi),
    })),
  };
}
