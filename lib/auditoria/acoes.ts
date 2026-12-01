// Lista fechada dos nomes de ação gravados em `registro_acao` (formato `entidade.verbo`).
// Um nome fora desta lista não compila em `registrarAcao`.
// Card que precisar de nome novo acrescenta aqui (e cita o nome no próprio card).

export const ACOES = [
  "tablet.criado",
  "tablet.codigo_regenerado",
  "tablet.vinculado",
  "tablet.desvinculado",
  "tablet.editado",
  "tablet.arquivado",
  "meta.alterada",
  "dias_uteis.alterados",
  "pausa.classificada",
  "pausa.regra_alterada",
  "motivo.criado",
  "motivo.desativado",
  "mesa.operadora_alterada",
  "mesa.medida_alterada",
  "mesa.criada",
  "operadora.criada",
  "operadora.removida",
  "jornada.fechada",
  "jornada.reaberta",
  "jornada.revisada",
  "lote.fechado",
  // Trocar o tamanho sem fechar o lote/pacote e reabrir o fechado por engano.
  "lote.medida_alterada",
  "lote.reaberto",
  "op.criada",
  "op.expedida",
  "estoque.ajustado",
  "estoque.minimo_alterado",
  "registro.corrigido",
  "dia.lancado",
  "exportacao.gerada",
  "usuario.criado",
  "usuario.senha_trocada",
  "usuario.desativado",
  "login.sucesso",
  "login.recusado",
  "login.saida",
  // SCRUM-75 (Editar e cancelar OP).
  "op.editada",
  "op.cancelada",
  // SCRUM-89 (Admin › Botões ESP32).
  "botao.criado",
  "botao.editado",
  "botao.token_gerado",
  "botao.desativado",
  "botao.reativado",
] as const;

export type Acao = (typeof ACOES)[number];
