// Estados da casca do operador e do cabeçalho de tela na galeria (SCRUM-45). Data e hora do protótipo
// ("Terça, 03/11", 15:36). A etiqueta "Só leitura" e a pílula longa não têm quadro: vêm do card.
import type { VistaCabecalhoTelaProps } from "@/components/vistas/VistaCabecalhoTela";
import type { VistaCascaOperadorProps } from "@/components/vistas/VistaCascaOperador";
import type { EstadoDe } from "@/lib/telas/registro";

const FIXOS = { dataFixa: "Terça, 03/11", horaFixa: "15:36" } as const;

export const cascaOperador: Record<EstadoDe<"casca-operador">, VistaCascaOperadorProps> = {
  padrao: { setor: "inj", sufixo: "Produção de placas", situacao: "rodando", comPausar: true, ...FIXOS },
  montagem: { setor: "mon", situacao: "rodando", comPausar: true, ...FIXOS },
  teste: { setor: "tes", situacao: "rodando", comPausar: true, ...FIXOS },
  "sem-producao": { setor: "inj", sufixo: "Produção de placas", situacao: "sem_producao", comPausar: true, ...FIXOS },
  fechado: { setor: "tes", situacao: "fechado", comPausar: true, ...FIXOS },
  "so-leitura": { setor: "mon", situacao: "rodando", somenteLeitura: true, comPausar: true, ...FIXOS },
  "sem-pausar": { setor: "inj", sufixo: "Produção de placas", situacao: "rodando", ...FIXOS },
  "pilula-longa": {
    setor: "inj",
    sufixo: "Produção de placas",
    situacao: "pausado",
    // 60 caracteres: termina em reticências sem mudar a altura da barra em 1280 (CA5).
    textoSituacao: "Pausado · Manutenção · Troca do molde da cabeça e do caninho",
    somenteLeitura: true,
    comPausar: true,
    ...FIXOS,
  },
};

export const cabecalhoTela: Record<EstadoDe<"cabecalho-tela">, VistaCabecalhoTelaProps> = {
  padrao: { hrefVoltar: "/area", rotuloVoltar: "Voltar para Área", titulo: "Escolha o setor" },
  historico: {
    hrefVoltar: "/fabrica/injetora",
    rotuloVoltar: "Voltar para Injetora",
    sobretitulo: { setor: "inj", texto: "Histórico" },
    titulo: "Dias anteriores",
    subtitulo: "Placas boas, perdas e lotes de cada dia",
    acoes: ["Baixar CSV"],
    voltar52: true,
  },
  mesas: {
    hrefVoltar: "/fabrica/montagem",
    rotuloVoltar: "Voltar para Montagem",
    sobretitulo: { setor: "mon" },
    titulo: "Mesas",
    subtitulo: "Quem está em cada mesa e em qual medida",
    acoes: ["Operadoras", "+ Adicionar mesa"],
  },
};
