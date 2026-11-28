// Componentes de base (SCRUM-26). Galeria com todas as variantes: /dev/ui.
// "C" = Client Component; o resto funciona em Server Component.

export { Azulejo, GradeAzulejos } from "./Azulejo";
export type { AzulejoProps, ColunasPorFaixa, GradeAzulejosProps, TomAzulejo } from "./Azulejo";
export { Botao, classesDoBotao } from "./Botao";
export type { BotaoProps, VarianteBotao } from "./Botao";
export { BotaoVoltar } from "./BotaoVoltar";
export type { BotaoVoltarProps } from "./BotaoVoltar";
export { CaixaMarcar } from "./CaixaMarcar"; // C
export type { CaixaMarcarProps } from "./CaixaMarcar";
export { CampoBusca } from "./CampoBusca"; // C
export type { CampoBuscaProps } from "./CampoBusca";
export { CampoSenha } from "./CampoSenha"; // C
export type { CampoSenhaProps } from "./CampoSenha";
export { CampoTexto } from "./CampoTexto"; // C
export type { CampoTextoProps } from "./CampoTexto";
export { Cartao } from "./Cartao";
export type { CartaoProps, VarianteCartao } from "./Cartao";
export { ChipFiltro } from "./ChipFiltro"; // C
export type { ChipFiltroProps } from "./ChipFiltro";
export { ChipMedida } from "./ChipMedida";
export type { ChipMedidaProps, TomChip } from "./ChipMedida";
export { Contador } from "./Contador"; // C
export type { ContadorProps, PorteContador } from "./Contador";
export { Esqueleto, EstadoErro, EstadoVazio } from "./Estados";
export type { EsqueletoProps, EstadoErroProps, EstadoVazioProps } from "./Estados";
export type { Altura, TamanhoTexto } from "./estilos";
export { Icone, NOMES_DE_ICONE } from "./Icone";
export type { IconeProps, NomeIcone } from "./Icone";
export { PilulaEstado, TEXTO_DO_ESTADO } from "./PilulaEstado";
export type { EstadoPilula, PilulaEstadoProps } from "./PilulaEstado";
export { Pilulas } from "./Pilulas"; // C
export type { OpcaoPilula, PilulasProps } from "./Pilulas";
export { NOME_CURTO_SETOR, NOME_SETOR, RotuloSetor } from "./RotuloSetor";
export type { RotuloSetorProps } from "./RotuloSetor";
export { Segmentado } from "./Segmentado";
export type { OpcaoSegmentado, SegmentadoProps } from "./Segmentado";
export { Selecao } from "./Selecao"; // C
export type { OpcaoSelecao, SelecaoProps } from "./Selecao";
