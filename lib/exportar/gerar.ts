// Gera o arquivo de um relatório (CSV ou Excel) a partir dos filtros e do trecho já resolvido. Usado pela Server
// Action (que valida o pedido) e pela rota de download (que refaz o arquivo da linha de `exportacao`).
import { lerDadosDoRelatorio } from "../consultas/exportar";
import {
  csvDoRelatorio,
  type FiltrosExportar,
  montarRelatorio,
  nomeDoArquivo,
  type Relatorio,
} from "../dominio/exportar";
import { xlsxDosBlocos } from "./xlsx";

export type ArquivoGerado = { nome: string; tipoMime: string; bytes: Uint8Array; relatorio: Relatorio };

export const MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const MIME_CSV = "text/csv; charset=utf-8";

/** `null` quando o período não tem dado (nenhum arquivo é gerado). Só CSV e Excel: o PDF é gerado pela Lambda (`gerar-pdf.ts`). */
export async function gerarArquivo(
  filtros: FiltrosExportar,
  trecho: { de: string; ate: string },
  agora: Date = new Date(),
): Promise<ArquivoGerado | null> {
  if (filtros.formato === "pdf") throw new Error("O PDF não passa por aqui: use gerarPdfDoRelatorio.");
  const dados = await lerDadosDoRelatorio(trecho, { agora });
  const relatorio = montarRelatorio(dados, filtros, trecho);
  if (relatorio.semDados) return null;
  const nome = nomeDoArquivo(filtros, trecho);
  if (filtros.formato === "csv") {
    return { nome, tipoMime: MIME_CSV, bytes: new TextEncoder().encode(csvDoRelatorio(relatorio)), relatorio };
  }
  return { nome, tipoMime: MIME_XLSX, bytes: xlsxDosBlocos(relatorio.blocos), relatorio };
}
