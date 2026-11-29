// Catálogo inicial de pausas (SCRUM-47): as 7 categorias e os motivos por setor. Puro (sem banco): o seed grava,
// a galeria monta o catálogo de exemplo com ele.

export type CategoriaDoSeed = {
  id: string;
  nome: string;
  pergunta: string | null;
  cor: string;
  icone: string;
  planejada?: boolean;
  ordem: number;
};

/** SCRUM-47: as 7 categorias. Só Refeição é planejada. */
export const CATEGORIAS_DE_PAUSA: readonly CategoriaDoSeed[] = [
  { id: "manutencao", nome: "Manutenção", pergunta: "QUAL MANUTENÇÃO?", cor: "#F87171", icone: "chave", ordem: 1 },
  { id: "falta_material", nome: "Falta de material", pergunta: "FALTOU O QUÊ?", cor: "#FB923C", icone: "caixa", ordem: 2 },
  { id: "troca_medida", nome: "Troca de medida", pergunta: "QUE TIPO DE TROCA?", cor: "#E879F9", icone: "regua", ordem: 3 },
  { id: "refeicao", nome: "Refeição", pergunta: "QUAL REFEIÇÃO?", cor: "#64748B", icone: "talheres", planejada: true, ordem: 4 },
  { id: "energia_ar_agua", nome: "Energia, ar ou água", pergunta: "O QUE FALTOU?", cor: "#FACC15", icone: "raio", ordem: 5 },
  { id: "pessoas", nome: "Pessoas", pergunta: "O QUE ACONTECEU?", cor: "#A3E635", icone: "pessoas", ordem: 6 },
  { id: "outro", nome: "Outro", pergunta: null, cor: "#94A3B8", icone: "interrogacao", ordem: 7 },
];

export type ListaDeMotivos = Record<string, Partial<Record<"inj" | "mon" | "tes" | "comum", string[]>>>;

/** SCRUM-47: "lista inicial para conferir com a fábrica". `comum` = os três setores. */
export const MOTIVOS_DE_PAUSA: ListaDeMotivos = {
  manutencao: {
    inj: ["Molde", "Resistência / aquecimento", "Sistema hidráulico", "Bico / canhão", "Refrigeração", "Painel elétrico"],
    mon: ["Bancada / mesa", "Botão ESP32", "Ferramenta", "Elétrica"],
    tes: ["Bancada de teste", "Compressor / ar", "Manômetro", "Vedação / conexão"],
  },
  falta_material: {
    inj: ["Matéria-prima", "Pigmento / aditivo", "Peça de reposição"],
    mon: ["Placas da Injetora", "Componentes", "Insumos"],
    tes: ["Placas da Montagem", "Embalagem", "Etiquetas"],
  },
  troca_medida: {
    inj: ["Troca de molde", "Aquecimento da máquina", "Regulagem"],
    mon: ["Troca de medida", "Organização da bancada"],
    tes: ["Troca de medida", "Ajuste da bancada"],
  },
  refeicao: { comum: ["Almoço", "Café"] },
  energia_ar_agua: { comum: ["Queda de energia", "Falta de ar comprimido", "Falta de água"] },
  pessoas: { comum: ["Operador ausente", "Reunião", "Treinamento"] },
};
