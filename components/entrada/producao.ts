// Produção de hoje no cartão Fábrica da Área (SCRUM-40): tipos e textos. Puro (sem React).
// O formato é um pedaço do `ResumoAgora` de lib/consultas/agora.ts (SCRUM-39): a página e a rota
// /api/agora entregam o resumo inteiro, e aqui só se lê o que a linha mostra.
import { formatarNumero } from "@/lib/formatar";
import type { SetorId } from "@/lib/dominio/tablets";

export type SituacaoDaLinha = "rodando" | "sem_producao" | "fechado" | "pausado" | "parado_sem_motivo";

export type LinhaDaArea = {
  setorId: SetorId;
  nome: string;
  /** Placas boas (Injetora), montadas (Montagem) ou embaladas (Teste & Embalagem) hoje. */
  valor: number;
  meta: number;
  /** % da barra, travado em 100. */
  pctBarra: number | null;
  situacao: SituacaoDaLinha;
  /** Categoria da pausa (SCRUM-47); `null` enquanto não houver. */
  pausaCategoria: string | null;
  /** Início da parada sem motivo, ISO (SCRUM-47). */
  paradoDesde: string | null;
};

export type ResumoDaArea = {
  setores: readonly LinhaDaArea[];
  /** Hora do servidor (ISO) em que o resumo foi montado. */
  atualizadoEm: string;
};

/** Situação em texto e se pede atenção (âmbar). `agora` em ms, para os minutos da parada. */
export function textoDaSituacao(linha: LinhaDaArea, agora: number): { texto: string; atencao: boolean } {
  switch (linha.situacao) {
    case "pausado":
      return {
        texto: linha.pausaCategoria ? `pausado · ${linha.pausaCategoria.toLocaleLowerCase("pt-BR")}` : "pausado",
        atencao: true,
      };
    case "parado_sem_motivo": {
      const desde = linha.paradoDesde ? Date.parse(linha.paradoDesde) : Number.NaN;
      if (!Number.isFinite(desde)) return { texto: "parada sem motivo", atencao: true };
      const minutos = Math.max(0, Math.floor((agora - desde) / 60_000));
      return { texto: `parada sem motivo · ${minutos} min`, atencao: true };
    }
    case "fechado":
      return { texto: "dia fechado", atencao: false };
    case "sem_producao":
      return { texto: "sem produção hoje", atencao: false };
    default:
      return { texto: "em produção", atencao: false };
  }
}

/** "PRODUÇÃO DE HOJE · META 270 POR SETOR" com a mesma meta nos três; senão só "PRODUÇÃO DE HOJE". */
export function rotuloDaLista(setores: readonly LinhaDaArea[] | null): string {
  const metas = new Set(setores?.map((s) => s.meta));
  if (!setores?.length || metas.size !== 1) return "PRODUÇÃO DE HOJE";
  return `PRODUÇÃO DE HOJE · META ${formatarNumero(setores[0].meta)} POR SETOR`;
}

/** Só o que a Área usa do resumo (a página manda menos dados ao navegador). */
export function paraArea(resumo: ResumoDaArea): ResumoDaArea {
  return {
    atualizadoEm: resumo.atualizadoEm,
    setores: resumo.setores.map((s) => ({
      setorId: s.setorId,
      nome: s.nome,
      valor: s.valor,
      meta: s.meta,
      pctBarra: s.pctBarra,
      situacao: s.situacao,
      pausaCategoria: s.pausaCategoria,
      paradoDesde: s.paradoDesde,
    })),
  };
}
