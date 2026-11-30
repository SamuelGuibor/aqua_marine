// Registro das telas da galeria /dev/telas e da conferência de largura (docs/larguras.md).
// Cada card de tela acrescenta a sua aqui e a vista em app/dev/telas/[tela]/vistas.tsx.
// Lido também pelos testes: sem React e sem o atalho @/.
import type { NomeDeJanela } from "./janelas";

export type ExcecaoDeToque = {
  /** Seletor CSS do que pode ficar menor que o alvo mínimo. */
  seletor: string;
  motivo: string;
};

export type Tela = {
  /** O primeiro é o padrão. */
  estados: readonly [string, ...string[]];
  /** Janelas em que a página não pode rolar na vertical. */
  naoRola: readonly NomeDeJanela[];
  /** Para um estado que difere dos outros: substitui `naoRola`. */
  naoRolaPorEstado?: Readonly<Record<string, readonly NomeDeJanela[]>>;
  excecoesDeToque: readonly ExcecaoDeToque[];
};

export const TELAS = {
  // Vista de exemplo: não é uma tela do sistema, prova a ferramenta e as duas cascas.
  exemplo: {
    estados: ["padrao", "vazio", "miolo-rola"],
    naoRola: ["pc", "tablet-h", "tablet-v", "rh-tablet"],
    excecoesDeToque: [],
  },
  // Páginas de erro (app/error.tsx, app/global-error.tsx) e de não encontrado (app/not-found.tsx).
  erro: {
    estados: ["erro", "nao-encontrado"],
    naoRola: ["pc", "tablet-h", "tablet-v", "rh-tablet"],
    excecoesDeToque: [],
  },
  // Entrar (SCRUM-35), quadros Tela-Entrar-*. Cabe sem rolar em pc, tablet-h e tablet-v.
  entrar: {
    estados: ["padrao", "erro", "enviando", "muitas-tentativas", "sem-conexao"],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    excecoesDeToque: [],
  },
  // Escolher área (SCRUM-40), quadros Tela-Area-*. Cabe sem rolar em pc, tablet-h e tablet-v.
  area: {
    estados: [
      "padrao",
      "sem-producao",
      "carregando",
      "erro",
      "vinculado",
      "admin",
      "acima-da-meta",
      "limite",
    ],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    excecoesDeToque: [
      {
        seletor: '[data-alvo="sair"]',
        motivo: "\"Sair\" do cabeçalho tem 44 px no celular, como na tabela por largura do SCRUM-40 (48 do tablet para cima).",
      },
    ],
  },
  // Configurar tablet (SCRUM-42), quadros Tela-ConfigTablet-*. Não rola em pc, tablet-h e tablet-v nos dois estados.
  "config-tablet": {
    estados: [
      "padrao",
      "pronto",
      "vinculando",
      "erro",
      "sem-conexao",
      "muitas-tentativas",
      "camera-negada",
      "vinculado",
      "vinculado-teste",
      "confirmar-outro-id",
      "tela-cheia-indisponivel",
    ],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    excecoesDeToque: [],
  },
  // Admin › Tablets (SCRUM-41), quadros Tela-AdminTablets-*. A página inteira rola em pc, tablet-h e
  // celular; no tablet-v o quadro tem a altura da janela (não rola) no estado padrão.
  "admin-tablets": {
    estados: [
      "padrao",
      "aguardando",
      "novo",
      "editar",
      "confirmar-novo-id",
      "confirmar-desvincular",
      "erro-nome",
      "vazio",
      "copiado",
      "limite",
    ],
    naoRola: ["tablet-v"],
    // A confirmação embutida e a lista longa passam da altura do quadro: rolam, como no pc.
    naoRolaPorEstado: { "confirmar-novo-id": [], "confirmar-desvincular": [], limite: [] },
    excecoesDeToque: [],
  },
  // Admin › Botões ESP32 (SCRUM-89): sem quadro; o arranjo, as medidas e o "não rola" de Admin › Tablets
  // (no tablet em pé o estado padrão cabe; os outros podem rolar).
  "admin-botoes": {
    estados: [
      "padrao",
      "token",
      "copiado",
      "nunca-conectou",
      "desativado",
      "novo",
      "editar",
      "confirmar-novo-token",
      "confirmar-desativar",
      "erro-mesa",
      "vazio",
      "sem-atualizar",
      "limite",
    ],
    naoRola: ["tablet-v"],
    naoRolaPorEstado: { token: [], copiado: [], "confirmar-novo-token": [], "confirmar-desativar": [], limite: [] },
    excecoesDeToque: [],
  },
  // Admin › Usuários (SCRUM-43): sem quadro; a casca e as medidas de Admin › Tablets. Sem quadro, a
  // matriz não exige nada: a página inteira rola.
  "admin-usuarios": {
    estados: [
      "padrao",
      "novo",
      "erro-senha",
      "redefinir",
      "confirmar-desativar",
      "erro-desativar",
      "desativado",
    ],
    naoRola: [],
    excecoesDeToque: [],
  },
  // Admin › Registro de ações (SCRUM-43): sem quadro; como Admin › Usuários.
  "admin-registro": {
    estados: ["padrao", "filtrado", "detalhe", "vazio"],
    naoRola: [],
    excecoesDeToque: [],
  },
  // Casca do operador (SCRUM-45): barra do setor dos quadros Tela-Injetora/Montagem/Teste-*, miolo vazio.
  // Não rola em pc, tablet-h e tablet-v (CA8); no celular a barra tem duas linhas e a página pode rolar.
  "casca-operador": {
    estados: ["padrao", "montagem", "teste", "sem-producao", "fechado", "so-leitura", "sem-pausar", "pilula-longa"],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    excecoesDeToque: [],
  },
  // Cabeçalho de tela (SCRUM-45) de Setores, Mesas e Históricos, numa casca "miolo que rola".
  "cabecalho-tela": {
    estados: ["padrao", "historico", "mesas", "subtitulo"],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    excecoesDeToque: [],
  },
  // Fábrica (SCRUM-9 a SCRUM-12). Cada tela entra logo abaixo da sua marca.
  // [tela: setores]
  // Escolha o setor (SCRUM-46 e SCRUM-48), quadros Tela-Setores-*. Cabe sem rolar em pc, tablet-h e tablet-v
  // com até 2 setores parados; com 3 parados e motivo longo a faixa quebra e a página rola (decisão do card).
  setores: {
    estados: ["padrao", "sem-parada", "tres-parados", "carregando", "erro"],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    // Com setor parado as 3 faixas iguais do tablet em pé ganham a pílula e podem passar de 1280: a página
    // rola (nota técnica do SCRUM-46 e tabela por largura do SCRUM-48).
    naoRolaPorEstado: { padrao: ["pc", "tablet-h"], "tres-parados": [] },
    excecoesDeToque: [],
  },
  // [tela: injetora]
  // Injetora · operador (SCRUM-49, 50 e 52), quadros Tela-Injetora-*. Cabe sem rolar em pc, tablet-h e tablet-v,
  // inclusive com a confirmação de lote aberta (embutida no cartão); no celular a página rola.
  injetora: {
    estados: [
      "padrao",
      "confirmacao",
      "novo-lote",
      "meta-batida",
      "sem-registro",
      "fechar-zero",
      "dia-fechado",
      "so-leitura",
      "recusa",
      "limite",
      "pausa",
      "pausa-manual",
      "pausado",
      "pausado-longo",
    ],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    excecoesDeToque: [],
  },
  // [tela: teste]
  // Teste & Embalagem · operador (SCRUM-56, 57 e 59), quadros Tela-Teste-*. Cabe sem rolar em pc, tablet-h e
  // tablet-v, inclusive com a confirmação de pacote aberta; no celular a página rola.
  teste: {
    estados: [
      "padrao",
      "confirmacao",
      "novo-pacote",
      "meta-batida",
      "abaixo-da-meta",
      "sem-registro",
      "fechar-zero",
      "placas-8",
      "placas-1",
      "placas-30",
      "dia-fechado",
      "so-leitura",
      "limite",
      "pausa",
      "pausado",
    ],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    // "Fechar o dia com zero?" no tablet em pé: a pergunta e os botões descem para baixo do título do Resumo do
    // dia e a página passa 42 px de 1280 (rola só enquanto a confirmação está aberta).
    naoRolaPorEstado: { "fechar-zero": ["pc", "tablet-h"] },
    excecoesDeToque: [],
  },
  // [tela: montagem]
  // Montagem (SCRUM-54), quadros Tela-Montagem-*. Com até 3 raias cabe sem rolar em pc, tablet-h e tablet-v (CA8);
  // com 4 operadoras cada raia mantém os 150 px e a página rola (decisão do card).
  montagem: {
    estados: [
      "padrao",
      "meta-batida",
      "sem-mesa",
      "quatro-operadoras",
      "tres-mesas",
      "fechar-zero",
      "dia-fechado",
      "so-leitura",
      "pausa",
      "pausado",
    ],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    // Uma operadora em 3 mesas: no tablet deitado a raia dela quebra os cartões em 2 linhas e as 3 raias passam de
    // 800 (878 px de página); no pc (900) e no tablet em pé (cartões numa linha) cabe.
    naoRolaPorEstado: { "quatro-operadoras": [], "tres-mesas": ["pc", "tablet-v"] },
    excecoesDeToque: [],
  },
  // [tela: mesas]
  // Painel de Mesas (SCRUM-53) e gaveta de Operadoras (SCRUM-55), quadros Tela-Mesas-*. Casca "miolo que rola": a
  // página não rola em pc, tablet-h e tablet-v (só a lista rola), nem com 14 mesas.
  mesas: {
    estados: [
      "padrao",
      "operadoras",
      "operadoras-remover",
      "operadoras-nome-repetido",
      "corrigir",
      "sem-pendentes",
      "sem-conexao",
      "vazia",
      "muitas-mesas",
    ],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    excecoesDeToque: [],
  },
  // [tela: historicos]
  // Históricos (SCRUM-63, 64, 65), quadros Tela-HistInjetora/HistMontagem/HistTeste-*. Casca "miolo que rola": em pc,
  // tablet-h e tablet-v a página não rola (cabeçalho, filtros e resumo parados; só a lista de dias rola).
  "hist-injetora": {
    estados: ["padrao", "medida-3m", "medida-sem-dia", "sem-dias", "hoje", "exportado", "fechado", "carregando", "erro"],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    excecoesDeToque: [
      {
        seletor: '[data-alvo="medida-do-dia"]',
        motivo: "Segmentado `Por medida` do dia com 44 px em todas as larguras (tabela por largura do SCRUM-63).",
      },
    ],
  },
  "hist-montagem": {
    estados: ["padrao", "alerta", "lancado-rh", "medida-3m", "sem-revisar", "medida-sem-dia", "exportado", "carregando", "erro"],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    excecoesDeToque: [],
  },
  "hist-teste": {
    estados: [
      "padrao",
      "30-dias",
      "busca-sexta",
      "busca-21",
      "busca-sem-achado",
      "hoje",
      "mes-com-hoje",
      "medida-3m",
      "medida-sem-dia",
      "exportado",
      "carregando",
      "erro",
    ],
    naoRola: ["pc", "tablet-h", "tablet-v"],
    excecoesDeToque: [
      {
        seletor: '[data-alvo="limpar-busca"]',
        motivo: "Botão × da busca com 44×44 em todas as larguras, dentro do campo de 58 px (tabela por largura do SCRUM-65).",
      },
    ],
  },
  // RH (SCRUM-15 em diante). Cada tela entra logo abaixo da sua marca. A página do RH rola em todas as janelas.
  // [tela: rh-navegacao]
  // Barra do RH (SCRUM-66) com o miolo provisório de cada aba (estado = aba ativa).
  "rh-navegacao": {
    estados: ["agora", "desempenho", "pedidos", "pausas"],
    naoRola: [],
    excecoesDeToque: [],
  },
  // [tela: rh-agora]
  // RH · Agora (SCRUM-67 e SCRUM-68), quadros RH2-Agora-*. A página rola na vertical em todas as janelas.
  "rh-agora": {
    estados: [
      "padrao",
      "sem-producao",
      "medida-2",
      "medida-3",
      "meta-batida",
      "metas-diferentes",
      "dica",
      "folha",
      "sem-atualizar",
      "carregando",
      "erro",
      "limite",
      "foco-inj",
      "foco-mon",
      "foco-tes",
      "foco-mon-3m",
    ],
    naoRola: [],
    excecoesDeToque: [],
  },
  // [tela: rh-desempenho]
  // RH · Desempenho (SCRUM-70 a 73), quadros RH2-Desempenho-*. A página rola na vertical em todas as janelas.
  "rh-desempenho": {
    estados: [
      "padrao",
      "sete-dias",
      "medida-3",
      "setor-mon",
      "operadora",
      "mais-filtros",
      "folha",
      "dica",
      "hoje",
      "trimestre",
      "vazio",
      "carregando",
      "erro",
      "mes-cheio",
      "dia-0911",
      "origem-adm",
      "aba-operadoras",
      "registro-inj",
      "registro-mon",
      "registro-tes",
      "registro-vazio",
      "registro-corrigido",
      "registro-rh",
      "registro-carregando",
      "registro-revisar",
      "corrigir",
      "corrigir-erro",
      "lancar",
    ],
    naoRola: [],
    excecoesDeToque: [],
  },
  // [tela: rh-pedidos]
  // RH · Pedidos e estoque (SCRUM-74, 75 e 76), quadros RH2-Pedidos-*. A página rola em todas as janelas; com a OP
  // aberta (ou um formulário) o painel rola por dentro e a página de trás continua do tamanho dela.
  "rh-pedidos": {
    estados: [
      "padrao",
      "medida-3",
      "medida-4",
      "dica",
      "folha",
      "op-aberta",
      "expedir",
      "nova-op",
      "editar-op",
      "minimos",
      "ajuste",
      "varias-ops",
      "op-parcial",
      "busca-vazia",
      "aba-abertas",
      "vazio",
      "carregando",
      "erro",
      "limite",
    ],
    naoRola: [],
    excecoesDeToque: [],
  },
  // [tela: rh-pausas]
  // RH · Pausas (SCRUM-77, 78, 79), quadros RH2-Pausas-*. A página rola em todas as janelas; os painéis
  // (Classificar, Motivos e regras) rolam por dentro.
  "rh-pausas": {
    estados: [
      "padrao",
      "ontem",
      "mes",
      "montagem",
      "ontem-montagem",
      "motivo-manutencao",
      "vazio",
      "dica",
      "folha",
      "parado-sem-motivo",
      "carregando",
      "erro",
      "limite",
      "classificar",
      "classificar-manutencao",
      "classificar-pronto",
      "reclassificar",
      "motivos",
      "motivos-montagem",
      "motivos-teste",
      "motivos-rascunho",
      "regras-salvas",
    ],
    // Com um painel aberto a página de trás não rola (html com overflow hidden, conferido em rh-pausas.larguras.ts);
    // a medida da conferência geral é a altura do documento, que continua a da página.
    naoRola: [],
    excecoesDeToque: [],
  },
} as const satisfies Record<string, Tela>;

export type NomeDeTela = keyof typeof TELAS;

export type EstadoDe<T extends NomeDeTela> =
  (typeof TELAS)[T]["estados"][number];

export const NOMES_DE_TELA = Object.keys(TELAS) as NomeDeTela[];

export function ehNomeDeTela(nome: string): nome is NomeDeTela {
  return Object.hasOwn(TELAS, nome);
}

/** O estado pedido, se a tela o tiver; senão, o padrão. */
export function estadoDaTela(
  nome: NomeDeTela,
  pedido: string | string[] | undefined,
): string {
  const { estados }: Tela = TELAS[nome];
  return estados.find((estado) => estado === pedido) ?? estados[0];
}
