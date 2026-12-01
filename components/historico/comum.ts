// O que as três vistas de histórico (SCRUM-63, 64, 65) montam igual: caminho, voltar, título, arquivo, rota do CSV,
// medidas do filtro e o texto da lista vazia. Puro (sem React).
import type { CorrigirLote } from "@/components/historico/LotesDoDia";
import {
  type HistoricoDoSetor,
  nomeDoArquivo,
  NOME_DO_SETOR_NO_ARQUIVO,
  type Periodo,
  PERIODO_PADRAO,
  textoDaMedida,
  tituloDoPeriodo,
} from "@/lib/dominio/historico";
import { MEDIDAS } from "@/lib/dominio/medidas";
import { ROTA_SETOR, type SetorId } from "@/lib/dominio/tablets";

const VOLTAR: Record<SetorId, string> = {
  inj: "Voltar para a Injetora",
  mon: "Voltar para a Montagem",
  tes: "Voltar para Teste e Embalagem",
};

/** A parte da casca que não depende dos números. `hoje` vem do histórico (ou de quem chama, sem ele). */
export function cascaDoHistorico(
  setor: SetorId,
  periodo: Periodo,
  medida: number | null,
  historico: HistoricoDoSetor | null,
  hoje: string,
  nomeDoMes = false,
) {
  const busca = new URLSearchParams();
  busca.set("periodo", periodo);
  busca.set("medida", textoDaMedida(medida));
  return {
    setor,
    caminho: `${ROTA_SETOR[setor]}/historico`,
    hrefVoltar: ROTA_SETOR[setor],
    rotuloVoltar: VOLTAR[setor],
    titulo: tituloDoPeriodo(periodo ?? PERIODO_PADRAO, historico?.hoje ?? hoje, nomeDoMes),
    periodo,
    medida,
    medidas: historico?.medidasAtivas.length ? historico.medidasAtivas : [...MEDIDAS],
    arquivo: nomeDoArquivo(setor, periodo, medida),
    hrefCsv: `/api/historico/${NOME_DO_SETOR_NO_ARQUIVO[setor]}/csv?${busca.toString()}`,
    textoVazio: medida === null ? "Nenhum dia com registro no período." : "Nenhum dia com esta medida no período.",
  };
}

/** Props de toda vista de histórico. */
export type VistaHistoricoProps = {
  periodo: Periodo;
  medida: number | null;
  /** `null` enquanto carrega ou quando a leitura falhou. */
  historico: HistoricoDoSetor | null;
  estado: "pronto" | "carregando" | "erro";
  /** Dia de hoje (`AAAA-MM-DD`) para o título sem histórico (carregando, erro). */
  hoje: string;
  diaInicial?: string | null;
  /** Só para a galeria. */
  arquivoGerado?: string;
  /** Sessão de RH ou Admin: a action do "Corrigir" nos lotes/pacotes do dia. */
  corrigirLote?: CorrigirLote;
};
