// Leitura de Admin › Botões ESP32 (SCRUM-89): os botões e as mesas do formulário. Sem cache: a situação e o
// último pulso mudam o tempo todo. Não confere papel (a página e a rota conferem antes). Só de servidor.
import { asc, eq } from "drizzle-orm";

import type { Tx } from "../auth/banco";
import { botaoEsp32, mesa } from "../db/schema";

export type LinhaBotao = {
  id: string;
  nome: string;
  mesaId: string | null;
  mesaNumero: number | null;
  porta: number | null;
  ativo: boolean;
  ultimoHeartbeatEm: Date | null;
  ultimoPulsoEm: Date | null;
  firmware: string | null;
  rssi: number | null;
};

/** Mesa ativa e o botão que está nela (ativo ou não: um botão por mesa). */
export type MesaParaBotao = { id: string; numero: number; botaoId: string | null };

export type DadosDosBotoes = { botoes: LinhaBotao[]; mesas: MesaParaBotao[] };

export async function dadosDosBotoes(leitor: Pick<Tx, "select">): Promise<DadosDosBotoes> {
  const [botoes, mesas] = await Promise.all([
    leitor
      .select({
        id: botaoEsp32.id,
        nome: botaoEsp32.nome,
        mesaId: botaoEsp32.mesaId,
        mesaNumero: mesa.numero,
        porta: botaoEsp32.porta,
        ativo: botaoEsp32.ativo,
        ultimoHeartbeatEm: botaoEsp32.ultimoHeartbeatEm,
        ultimoPulsoEm: botaoEsp32.ultimoPulsoEm,
        firmware: botaoEsp32.firmware,
        rssi: botaoEsp32.rssi,
      })
      .from(botaoEsp32)
      .leftJoin(mesa, eq(mesa.id, botaoEsp32.mesaId))
      .orderBy(asc(botaoEsp32.criadoEm), asc(botaoEsp32.nome)),
    leitor
      .select({ id: mesa.id, numero: mesa.numero, botaoId: botaoEsp32.id })
      .from(mesa)
      .leftJoin(botaoEsp32, eq(botaoEsp32.mesaId, mesa.id))
      .where(eq(mesa.ativa, true))
      .orderBy(asc(mesa.numero)),
  ]);
  return { botoes, mesas };
}
