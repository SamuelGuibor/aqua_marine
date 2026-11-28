// Rejeição de uma operação da porta de escrita (SCRUM-38). Lançada dentro da transação do item:
// tudo o que o item já tinha escrito volta atrás, e quem chamou grava só a rejeição em `operacao_tablet`.
import type { MotivoRejeicao } from "../validacao/sync";

export class OperacaoRejeitada extends Error {
  readonly motivo: MotivoRejeicao;
  constructor(motivo: MotivoRejeicao) {
    super(`Operação rejeitada (${motivo}).`);
    this.name = "OperacaoRejeitada";
    this.motivo = motivo;
  }
}

/** Lança a rejeição; atalho para os `if` das regras. */
export function rejeitar(motivo: MotivoRejeicao): never {
  throw new OperacaoRejeitada(motivo);
}
