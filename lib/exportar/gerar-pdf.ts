// Gera o PDF de um relatório e o guarda no S3 (SCRUM-83): token curto da página de impressão → serviço de PDF (Lambda) →
// bucket. Devolve a chave do objeto (vai em `exportacao.arquivo_chave`). Lança `FalhaDoPdf` (serviço) ou o erro do S3.
// Sem banco: quem chama grava a linha de `exportacao`.
import type { FiltrosExportar } from "../dominio/exportar";
import { type ClienteS3, type ConfigS3, guardarPdf } from "./armazenamento";
import { origemDoApp, urlDeImpressao } from "./origem-app";
import { configDoPdf, FalhaDoPdf, gerarPdfPeloServico } from "./pdf";
import { rodapeDoPdf } from "./rodape";
import { gerarTokenDeImpressao, segredoDeImpressao } from "./token-impressao";

export type DependenciasDoPdf = {
  env?: Record<string, string | undefined>;
  fetcher?: typeof fetch;
  s3?: { cliente?: ClienteS3; config?: ConfigS3 | null };
};

export async function gerarPdfDoRelatorio(
  pedido: { id: string; filtros: FiltrosExportar; trecho: { de: string; ate: string }; agora: Date },
  { env = process.env, fetcher, s3 }: DependenciasDoPdf = {},
): Promise<string> {
  const segredo = segredoDeImpressao(env);
  const origem = origemDoApp(env);
  if (!segredo) throw new FalhaDoPdf("nao_configurado", "Falta o AUTH_SECRET para assinar a página de impressão.");
  if (!origem) throw new FalhaDoPdf("nao_configurado", "Falta o endereço do app (APP_URL) para a página de impressão.");

  const token = gerarTokenDeImpressao({ filtros: pedido.filtros, trecho: pedido.trecho, geradoEm: pedido.agora }, segredo, pedido.agora);
  const bytes = await gerarPdfPeloServico(
    { url: urlDeImpressao(origem, pedido.filtros.tipo, token), rodape: rodapeDoPdf(pedido.agora) },
    { config: configDoPdf(env), fetcher },
  );
  return guardarPdf(pedido.id, bytes, s3);
}
