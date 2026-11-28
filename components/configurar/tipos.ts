// Tipos do Configurar tablet (SCRUM-42), usados pela vista, pela página e pela galeria.
import type { SetorId } from "@/lib/dominio/tablets";

/** O cadastro ao qual este aparelho está ligado (vem do Admin › Tablets). */
export type VinculoDoAparelho = {
  nome: string;
  codigo: string;
  /** Nulo só no modo "TV da fábrica". */
  setorId: SetorId | null;
  setorNome: string | null;
};

export type SituacaoDoFormulario =
  | "livre"
  | "vinculando"
  | "erro"
  | "sem_conexao"
  | "muitas_tentativas"
  | "falha"
  | "camera_negada";

/** Estado inicial do formulário (a galeria mostra cada um; a página real começa vazio). */
export type InicioDoFormulario = { codigo?: string; situacao?: SituacaoDoFormulario };

/** Estado inicial do cartão vinculado (galeria). */
export type InicioDoCartao = { confirmando?: boolean };

/** Força o que o navegador permite (galeria); sem isto, vale o que o navegador diz. */
export type SuporteDoAparelho = { telaCheia?: boolean; manterAcordado?: boolean };
