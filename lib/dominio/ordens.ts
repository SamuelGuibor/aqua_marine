// Regras puras das Ordens de Produção (SCRUM-58; síntese de dados §2.9). Sem banco, sem `next/*`, sem relógio.
// Uma OP tem uma medida; "atendidos" = reservados + expedidos. O estado sai dos contadores:
// Aberta (nada atendido) → Em produção (parte) → Concluída (atendidos ≥ pedidos). A expedição é etapa à parte.
// Nunca se exclui: cancela (só enquanto nada saiu).

export type EstadoOP = "aberta" | "em_producao" | "concluida" | "cancelada";

export type ContadoresOP = { pedidos: number; reservados: number; expedidos: number };

export const atendidosDaOP = (op: Pick<ContadoresOP, "reservados" | "expedidos">) => op.reservados + op.expedidos;

export function estadoDaOP(op: ContadoresOP & { cancelada?: boolean }): EstadoOP {
  if (op.cancelada) return "cancelada";
  const atendidos = atendidosDaOP(op);
  if (atendidos <= 0) return "aberta";
  return atendidos >= op.pedidos ? "concluida" : "em_producao";
}

/** `15 → "OP-00015"`. */
export function numeroDaOP(numero: number): string {
  return `OP-${String(numero).padStart(5, "0")}`;
}

/** `"OP-00015"` (ou `"15"`) → 15; o que não for número de OP → `null`. */
export function lerNumeroDaOP(texto: string | null | undefined): number | null {
  const m = /^(?:OP-)?0*(\d{1,9})$/i.exec((texto ?? "").trim());
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 ? n : null;
}

export const TEXTO_DO_ESTADO_OP: Record<EstadoOP, string> = {
  aberta: "Aberta",
  em_producao: "Em produção",
  concluida: "Concluída",
  cancelada: "Cancelada",
};

/** Progresso em % (0 a 100, arredondado). */
export function progressoDaOP(op: ContadoresOP): number {
  if (op.pedidos <= 0) return 0;
  return Math.min(100, Math.round((atendidosDaOP(op) / op.pedidos) * 100));
}

/** Busca por trecho do número ("0001", "OP-00015") ou do cliente, sem diferenciar maiúsculas. */
export function opCasaComBusca(op: { numero: number; cliente: string | null }, busca: string): boolean {
  const q = busca.trim().toLowerCase();
  if (!q) return true;
  return `${numeroDaOP(op.numero)} ${op.cliente ?? "sem cliente"}`.toLowerCase().includes(q);
}

// ---------------------------------------------------------------------------
// Validações das escritas (a função de escrita confere de novo dentro da transação)
// ---------------------------------------------------------------------------

export type ErroDaOP =
  | "pacotes_invalidos"
  | "abaixo_do_expedido"
  | "medida_com_expedicao"
  | "ja_cancelada"
  | "com_expedicao"
  | "acima_do_reservado"
  | "data_invalida";

/** Pacotes pedidos numa edição: inteiro ≥ 1 e nunca menor que o que já saiu. */
export function conferirPedidos(pedidos: number, expedidos: number): ErroDaOP | null {
  if (!Number.isInteger(pedidos) || pedidos <= 0) return "pacotes_invalidos";
  if (pedidos < expedidos) return "abaixo_do_expedido";
  return null;
}

/** Cancelar: só OP não cancelada e sem nenhuma expedição. */
export function conferirCancelamento(op: { estado: EstadoOP; expedidos: number }): ErroDaOP | null {
  if (op.estado === "cancelada") return "ja_cancelada";
  if (op.expedidos > 0) return "com_expedicao";
  return null;
}

/** Expedir: inteiro ≥ 1, só o que está reservado para a OP, OP não cancelada; data não pode ser futura. */
export function conferirExpedicao(
  op: { estado: EstadoOP; reservados: number },
  pacotes: number,
  dia: string,
  hoje: string,
): ErroDaOP | null {
  if (op.estado === "cancelada") return "ja_cancelada";
  if (!Number.isInteger(pacotes) || pacotes <= 0) return "pacotes_invalidos";
  if (pacotes > op.reservados) return "acima_do_reservado";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia > hoje) return "data_invalida";
  return null;
}
