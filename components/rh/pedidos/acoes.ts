// O que a tela Pedidos e estoque chama para escrever (SCRUM-74, 75, 76) e o texto de cada recusa.
// A página passa as Server Actions de lib/acoes/pedidos.ts; a galeria, funções que só respondem "ok".
import type { ResultadoPedidos } from "@/lib/acoes/pedidos";

export type { ResultadoPedidos };

export type DadosFormOP = {
  id: string;
  cliente: string | null;
  medidaId: number;
  pedidos: number;
  dataEntrega: string | null;
  observacao: string | null;
};

export type AcoesPedidos = {
  criarOP: (d: DadosFormOP) => Promise<ResultadoPedidos>;
  editarOP: (d: DadosFormOP) => Promise<ResultadoPedidos>;
  cancelarOP: (opId: string) => Promise<ResultadoPedidos>;
  registrarExpedicao: (d: { id: string; opId: string; pacotes: number; dia: string }) => Promise<ResultadoPedidos>;
  ajustarEstoque: (d: { id: string; medidaId: number; pacotes: number; placas: number; motivo: string }) => Promise<ResultadoPedidos>;
  definirMinimos: (d: { porMedida: { medidaId: number; minimo: number | null }[] }) => Promise<ResultadoPedidos>;
};

export type Campo = "pacotes" | "medida" | "data" | "motivo" | "geral";

type Erro = Extract<ResultadoPedidos, { ok: false }>["erro"];

/** Campo e texto de cada recusa do servidor. */
export function mensagemDoErro(erro: Erro): { campo: Campo; texto: string } {
  switch (erro) {
    case "pacotes_invalidos":
      return { campo: "pacotes", texto: "Informe um número inteiro maior que zero." };
    case "abaixo_do_expedido":
      return { campo: "pacotes", texto: "Não pode ser menor que o que já foi expedido." };
    case "acima_do_reservado":
      return { campo: "pacotes", texto: "Só dá para expedir o que está reservado para esta OP." };
    case "estoque_negativo":
      return { campo: "pacotes", texto: "Estoque não pode ficar negativo" };
    case "medida_invalida":
      return { campo: "medida", texto: "Escolha a medida." };
    case "medida_com_expedicao":
      return { campo: "medida", texto: "A medida não muda depois de uma expedição." };
    case "data_invalida":
      return { campo: "data", texto: "Data inválida ou no futuro." };
    case "motivo_vazio":
      return { campo: "motivo", texto: "Informe o motivo." };
    case "com_expedicao":
      return { campo: "geral", texto: "A OP já tem expedição e não pode ser cancelada." };
    case "ja_cancelada":
      return { campo: "geral", texto: "Esta OP já foi cancelada." };
    case "nao_encontrada":
      return { campo: "geral", texto: "A OP não foi encontrada. Atualize a tela." };
    case "texto_longo":
      return { campo: "geral", texto: "Texto longo demais (até 500 caracteres)." };
    default:
      return { campo: "geral", texto: "Confira os campos e tente de novo." };
  }
}

/** Texto do campo numérico → inteiro, ou `null` (vazio ou inválido). */
export function lerInteiro(texto: string): number | null {
  const t = texto.trim().replace(/\s/g, "");
  if (!/^[-−]?\d+$/.test(t)) return null;
  return Number(t.replace("−", "-"));
}

/** Um id novo para o `idem` do formulário. */
export function novoIdem(): string {
  return crypto.randomUUID();
}
