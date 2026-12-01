// O registro de ações em português (SCRUM-43): o mapa único `acao` → texto e grupo do filtro,
// e os nomes dos campos e valores que aparecem no "antes" e no "depois".
// Puro: sem banco, sem `next/*`. A tela Admin › Registro de ações e os relatórios leem daqui.
import { ACOES, type Acao } from "./acoes";

/** Grupos do filtro "tipo de ação", na ordem da tela. */
export const GRUPOS = ["acesso", "tablets", "botoes", "producao", "metas", "pausas", "estoque", "usuarios"] as const;

export type GrupoAcao = (typeof GRUPOS)[number];

export const NOME_DO_GRUPO: Record<GrupoAcao, string> = {
  acesso: "Acesso",
  tablets: "Tablets",
  botoes: "Botões ESP32",
  producao: "Produção",
  metas: "Metas",
  pausas: "Pausas",
  estoque: "Estoque e pedidos",
  usuarios: "Usuários",
};

type NomeDaAcao = { texto: string; grupo: GrupoAcao };

/** Toda ação de `ACOES` tem texto e grupo: faltar uma não compila. */
export const NOME_DA_ACAO = {
  "tablet.criado": { texto: "Tablet criado", grupo: "tablets" },
  "tablet.codigo_regenerado": { texto: "Novo ID do tablet gerado", grupo: "tablets" },
  "tablet.vinculado": { texto: "Tablet vinculado", grupo: "tablets" },
  "tablet.desvinculado": { texto: "Tablet desvinculado", grupo: "tablets" },
  "tablet.editado": { texto: "Tablet editado", grupo: "tablets" },
  "tablet.arquivado": { texto: "Tablet arquivado", grupo: "tablets" },
  "meta.alterada": { texto: "Meta alterada", grupo: "metas" },
  "dias_uteis.alterados": { texto: "Dias úteis alterados", grupo: "metas" },
  "pausa.classificada": { texto: "Pausa classificada", grupo: "pausas" },
  "pausa.regra_alterada": { texto: "Regra de pausa alterada", grupo: "pausas" },
  "motivo.criado": { texto: "Motivo de pausa criado", grupo: "pausas" },
  "motivo.desativado": { texto: "Motivo de pausa desativado", grupo: "pausas" },
  "mesa.operadora_alterada": { texto: "Operadora da mesa trocada", grupo: "producao" },
  "mesa.medida_alterada": { texto: "Medida da mesa trocada", grupo: "producao" },
  "mesa.criada": { texto: "Mesa criada", grupo: "producao" },
  "operadora.criada": { texto: "Operadora cadastrada", grupo: "producao" },
  "operadora.removida": { texto: "Operadora removida", grupo: "producao" },
  "jornada.fechada": { texto: "Dia fechado", grupo: "producao" },
  "jornada.reaberta": { texto: "Dia reaberto", grupo: "producao" },
  "jornada.revisada": { texto: "Fechamento com zero revisado", grupo: "producao" },
  "lote.fechado": { texto: "Lote fechado", grupo: "producao" },
  "lote.medida_alterada": { texto: "Tamanho do lote trocado", grupo: "producao" },
  "lote.reaberto": { texto: "Lote reaberto", grupo: "producao" },
  "op.criada": { texto: "Ordem de produção criada", grupo: "estoque" },
  "op.expedida": { texto: "Ordem de produção expedida", grupo: "estoque" },
  "estoque.ajustado": { texto: "Estoque ajustado", grupo: "estoque" },
  "estoque.minimo_alterado": { texto: "Estoque mínimo alterado", grupo: "estoque" },
  "registro.corrigido": { texto: "Registro corrigido", grupo: "producao" },
  "dia.lancado": { texto: "Dia lançado pelo RH", grupo: "producao" },
  "exportacao.gerada": { texto: "Relatório exportado", grupo: "producao" },
  "usuario.criado": { texto: "Usuário criado", grupo: "usuarios" },
  "usuario.senha_trocada": { texto: "Senha redefinida", grupo: "usuarios" },
  "usuario.desativado": { texto: "Usuário desativado", grupo: "usuarios" },
  "login.sucesso": { texto: "Entrou no sistema", grupo: "acesso" },
  "login.recusado": { texto: "Senha recusada", grupo: "acesso" },
  "login.saida": { texto: "Saiu do sistema", grupo: "acesso" },
  "op.editada": { texto: "Ordem de produção editada", grupo: "estoque" },
  "op.cancelada": { texto: "Ordem de produção cancelada", grupo: "estoque" },
  "botao.criado": { texto: "Botão cadastrado", grupo: "botoes" },
  "botao.editado": { texto: "Botão editado", grupo: "botoes" },
  "botao.token_gerado": { texto: "Novo token do botão gerado", grupo: "botoes" },
  "botao.desativado": { texto: "Botão desativado", grupo: "botoes" },
  "botao.reativado": { texto: "Botão reativado", grupo: "botoes" },
} as const satisfies Record<Acao, NomeDaAcao>;

export function ehAcao(texto: string): texto is Acao {
  return (ACOES as readonly string[]).includes(texto);
}

export function ehGrupo(texto: string | undefined | null): texto is GrupoAcao {
  return (GRUPOS as readonly string[]).includes(texto ?? "");
}

/** "Tablet criado". A coluna é texto livre no banco: nome fora da lista volta como está. */
export function textoDaAcao(acao: string): string {
  return ehAcao(acao) ? NOME_DA_ACAO[acao].texto : acao;
}

export function grupoDaAcao(acao: string): GrupoAcao | null {
  return ehAcao(acao) ? NOME_DA_ACAO[acao].grupo : null;
}

/** As ações de um grupo, para o filtro (`acao in (...)`). */
export function acoesDoGrupo(grupo: GrupoAcao): Acao[] {
  return ACOES.filter((acao) => NOME_DA_ACAO[acao].grupo === grupo);
}

// --- "onde" ----------------------------------------------------------------

/** Nome do tipo de item afetado (coluna `entidade`), quando não há nome próprio para mostrar. */
export const NOME_DA_ENTIDADE: Record<string, string> = {
  tablet: "Tablet",
  botao_esp32: "Botão ESP32",
  usuario: "Usuário",
  mesa: "Mesa",
  operadora: "Operadora",
  meta: "Meta",
  meta_setor: "Meta",
  calendario_mes: "Dias úteis",
  jornada: "Dia de produção",
  lote: "Lote",
  pausa: "Pausa",
  motivo: "Motivo de pausa",
  op: "Ordem de produção",
  ordem_producao: "Ordem de produção",
  estoque: "Estoque",
  registro_producao: "Registro de produção",
  exportacao: "Relatório",
};

/** O item afetado: o nome dele (tablet, usuário) ou o tipo do item; "—" se não há. */
export function textoDoOnde(entidade: string | null, nome: string | null): string {
  if (nome) return nome;
  if (!entidade) return "—";
  return NOME_DA_ENTIDADE[entidade] ?? entidade;
}

// --- "antes" e "depois" ----------------------------------------------------

/** Nome dos campos gravados em `antes`/`depois`. Campo fora da lista aparece com o nome do banco. */
export const NOME_DO_CAMPO: Record<string, string> = {
  nome: "Nome",
  setor_id: "Setor",
  setorId: "Setor",
  codigo: "ID",
  papel: "Papel",
  ativo: "Situação",
  versao: "Versão da senha",
  vinculo_id: "Vínculo",
  revogado_motivo: "Motivo",
  motivo: "Motivo",
  arquivado_em: "Arquivado em",
  modo: "Modo",
  meta: "Meta",
  valor: "Valor",
  idem: "Chave do toque",
  mesa: "Mesa",
  porta: "Porta",
  chave: "Versão da chave do botão",
};

const SETOR: Record<string, string> = { inj: "Injetora", mon: "Montagem", tes: "Teste & Embalagem" };

const MOTIVO: Record<string, string> = {
  senha_incorreta: "Senha incorreta",
  muitas_tentativas: "Muitas tentativas",
  novo_codigo: "Novo ID gerado",
  desvinculado_admin: "Desvinculado pelo administrador",
  usar_outro_id: "Trocado no aparelho (usar outro ID)",
};

/** Valor de um campo em texto para a tela. */
export function textoDoValor(campo: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  if ((campo === "setor_id" || campo === "setorId") && typeof valor === "string") return SETOR[valor] ?? valor;
  if (campo === "papel" && typeof valor === "string") {
    return valor === "admin" ? "Administração" : valor === "rh" ? "RH" : valor;
  }
  if (campo === "ativo" && typeof valor === "boolean") return valor ? "Ativo" : "Desativado";
  if ((campo === "motivo" || campo === "revogado_motivo") && typeof valor === "string") {
    return MOTIVO[valor] ?? valor;
  }
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (typeof valor === "string" || typeof valor === "number") return String(valor);
  return JSON.stringify(valor);
}

export type CampoMudado = { campo: string; nome: string; valor: string };

/** `{ nome: "Tablet 2", setor_id: "inj" }` → linhas "Nome · Tablet 2", "Setor · Injetora". */
export function camposDe(registro: unknown): CampoMudado[] {
  if (registro === null || registro === undefined) return [];
  if (typeof registro !== "object" || Array.isArray(registro)) {
    return [{ campo: "valor", nome: "Valor", valor: textoDoValor("valor", registro) }];
  }
  return Object.entries(registro as Record<string, unknown>).map(([campo, valor]) => ({
    campo,
    nome: NOME_DO_CAMPO[campo] ?? campo,
    valor: textoDoValor(campo, valor),
  }));
}
