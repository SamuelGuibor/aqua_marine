// Regras puras do cadastro dos botões ESP32 (SCRUM-89): situação, validações e a força do sinal.
// Sem banco e sem React: usadas pela escrita, pela tela e pelos testes.

/** O botão manda sinal de vida a cada 30 s; passado este tempo sem nenhum, é "Sem sinal". */
export const LIMITE_SEM_SINAL_MS = 2 * 60_000;

export type SituacaoDoBotao = "funcionando" | "sem-sinal" | "nunca-conectou" | "desativado";

/** Derivada, nunca gravada: desativado vence; sem sinal de vida nenhum, "nunca conectou". */
export function situacaoDoBotao(
  botao: { ativo: boolean; ultimoHeartbeatEm: Date | null },
  agora: Date,
): SituacaoDoBotao {
  if (!botao.ativo) return "desativado";
  if (!botao.ultimoHeartbeatEm) return "nunca-conectou";
  return agora.getTime() - botao.ultimoHeartbeatEm.getTime() > LIMITE_SEM_SINAL_MS ? "sem-sinal" : "funcionando";
}

export const NOME_DO_BOTAO_MAXIMO = 60;

/** Nome obrigatório, sem espaços nas pontas e com até 60 caracteres. */
export function validarNomeDoBotao(texto: unknown): { ok: true; nome: string } | { ok: false } {
  const nome = typeof texto === "string" ? texto.trim() : "";
  return nome && nome.length <= NOME_DO_BOTAO_MAXIMO ? { ok: true, nome } : { ok: false };
}

export const PORTA_MAXIMA = 999;

/** "Porta" é só um número informativo do cadastro: vazio, ou inteiro de 1 a 999. */
export function validarPorta(valor: unknown): { ok: true; porta: number | null } | { ok: false } {
  if (valor === null || valor === undefined || valor === "") return { ok: true, porta: null };
  const texto = String(valor).trim();
  if (texto === "") return { ok: true, porta: null };
  const porta = /^\d{1,3}$/.test(texto) ? Number(texto) : 0;
  return porta >= 1 && porta <= PORTA_MAXIMA ? { ok: true, porta } : { ok: false };
}

/** "-61 dBm · bom": a força do Wi-Fi na mesa (quanto mais perto de zero, melhor). */
export function textoDoSinal(rssi: number | null): string | null {
  if (rssi === null) return null;
  const forca = rssi >= -60 ? "ótimo" : rssi >= -70 ? "bom" : rssi >= -80 ? "fraco" : "muito fraco";
  return `${rssi} dBm · ${forca}`;
}
