// Valores de exemplo do Configurar tablet (SCRUM-42), dos quadros Tela-ConfigTablet-* do protótipo.
// Estados sem quadro (vinculando, sem conexão, muitas tentativas, câmera negada, confirmação,
// tela cheia indisponível) seguem os textos do card.
import type { VinculoDoAparelho } from "@/components/configurar/tipos";
import type { VistaConfigTabletProps } from "@/components/vistas/VistaConfigTablet";
import type { EstadoDe } from "@/lib/telas/registro";

const montagem: VinculoDoAparelho = {
  nome: "Tablet Montagem",
  codigo: "TAB-MONT-01",
  setorId: "mon",
  setorNome: "Montagem",
};

// Nome comprido e o setor de nome mais longo: o limite do cartão.
const testeComprido: VinculoDoAparelho = {
  nome: "Tablet Teste & Embalagem · bancada 2 da linha principal",
  codigo: "TAB-TEST-103",
  setorId: "tes",
  setorNome: "Teste & Embalagem",
};

export const configTablet: Record<EstadoDe<"config-tablet">, VistaConfigTabletProps> = {
  padrao: { vinculo: null },
  pronto: { vinculo: null, inicioFormulario: { codigo: "TAB-MONT-01" } },
  vinculando: { vinculo: null, inicioFormulario: { codigo: "TAB-MONT-01", situacao: "vinculando" } },
  erro: { vinculo: null, inicioFormulario: { codigo: "TAB-MONT", situacao: "erro" } },
  "sem-conexao": { vinculo: null, inicioFormulario: { codigo: "TAB-MONT-01", situacao: "sem_conexao" } },
  "muitas-tentativas": {
    vinculo: null,
    inicioFormulario: { codigo: "TAB-MONT-07", situacao: "muitas_tentativas" },
  },
  "camera-negada": { vinculo: null, inicioFormulario: { situacao: "camera_negada" } },
  vinculado: { vinculo: montagem },
  "vinculado-teste": { vinculo: testeComprido },
  "confirmar-outro-id": { vinculo: montagem, inicioCartao: { confirmando: true } },
  "tela-cheia-indisponivel": { vinculo: montagem, suporte: { telaCheia: false } },
};
