// Sobreposições (SCRUM-27). Todas são Client Components; as que leem a URL precisam de <Suspense>.
// Galeria: /dev/ui (seção "Sobreposição").

export { Sobreposicao } from "./Sobreposicao";
export type {
  FormaCelular,
  FormaLarga,
  FormaSobreposicao,
  LarguraSobreposicao,
  SobreposicaoProps,
  VeuSobreposicao,
} from "./Sobreposicao";
export { BarraFiltros, FolhaFiltros } from "./Filtros";
export type { BarraFiltrosProps, FolhaFiltrosProps, GrupoFiltro } from "./Filtros";
export { MenuMais } from "./MenuMais";
export type { ItemMenu, MenuMaisProps } from "./MenuMais";
