"use server";
// RH · Exportar (SCRUM-81, SCRUM-83): confere `exigirRH()`, valida com zod, gera o arquivo, grava a linha em `exportacao` e
// o registro de ação, e devolve o endereço de download. Período sem dado = "sem_dados", sem arquivo e sem linha.
// CSV e Excel são refeitos a cada download. O PDF é gerado pela Lambda (`services/pdf`), guardado no S3 e a linha leva a
// chave em `arquivo_chave`; falha do serviço = linha `erro` e `pdf_falhou`, sem derrubar o Excel e o CSV.
import { randomUUID } from "node:crypto";

import { origemDaRequisicao } from "@/lib/auditoria/origem";
import { registrarAcao } from "@/lib/auditoria/registrar-acao";
import { exigirRH } from "@/lib/auth/acesso";
import { lerDadosDoRelatorio } from "@/lib/consultas/exportar";
import { dbLeitura, transacao } from "@/lib/db/cliente";
import { exportacao, medida } from "@/lib/db/schema";
import { erroDosFiltros, type FiltrosExportar, montarRelatorio, nomeDoArquivo, resolverPeriodo } from "@/lib/dominio/exportar";
import { diaDe } from "@/lib/dominio/tempo";
import { gerarArquivo } from "@/lib/exportar/gerar";
import { gerarPdfDoRelatorio } from "@/lib/exportar/gerar-pdf";
import { FalhaDoPdf } from "@/lib/exportar/pdf";
import { entradaExportar } from "@/lib/validacao/exportar";

export type ResultadoExportar =
  | { ok: true; id: string; nome: string; url: string }
  | { ok: false; erro: "dado_invalido" | "sem_setor" | "datas_invalidas" | "sem_dados" | "pdf_falhou" | "falhou" };

type Origem = Awaited<ReturnType<typeof origemDaRequisicao>>;
type Pedido = {
  usuarioId: string;
  filtros: FiltrosExportar;
  trecho: { de: string; ate: string };
  agora: Date;
  base: Omit<typeof exportacao.$inferInsert, "status" | "arquivoChave" | "erro" | "id">;
  origem: Origem;
};

const mensagemDoErro = (e: unknown) => (e instanceof Error ? e.message.slice(0, 500) : "erro");

export async function gerarExportacao(dados: unknown): Promise<ResultadoExportar> {
  const { usuarioId } = await exigirRH();
  const lido = entradaExportar.safeParse(dados);
  if (!lido.success) return { ok: false, erro: "dado_invalido" };
  const filtros: FiltrosExportar = lido.data;
  const invalido = erroDosFiltros(filtros);
  if (invalido) return { ok: false, erro: invalido };

  const agora = new Date();
  const trecho = resolverPeriodo(filtros.periodo, diaDe(agora));
  if (!trecho) return { ok: false, erro: "sem_dados" };

  const origem = await origemDaRequisicao();
  let medidaId: number | null = null;
  if (filtros.medida !== null) {
    const linhas = await dbLeitura().select({ id: medida.id, comprimentoM: medida.comprimentoM }).from(medida);
    medidaId = linhas.find((m) => Number(m.comprimentoM) === filtros.medida)?.id ?? null;
    if (medidaId === null) return { ok: false, erro: "dado_invalido" };
  }
  const base = {
    usuarioId,
    tipo: filtros.tipo,
    formato: filtros.formato,
    periodoDe: trecho.de,
    periodoAte: trecho.ate,
    medidaId,
    setores: filtros.setores,
    secoes: filtros.secoes,
  } as const;
  const pedido: Pedido = { usuarioId, filtros, trecho, agora, base, origem };

  return filtros.formato === "pdf" ? exportarPdf(pedido) : exportarPlanilha(pedido);
}

async function registrarPronta({ usuarioId, filtros, trecho, base, origem }: Pedido, id: string | undefined, arquivoChave?: string) {
  return transacao(async (tx) => {
    const [linha] = await tx
      .insert(exportacao)
      .values({ ...base, ...(id ? { id } : {}), status: "pronto", ...(arquivoChave ? { arquivoChave } : {}) })
      .returning({ id: exportacao.id });
    await registrarAcao(tx, {
      acao: "exportacao.gerada",
      ator: { tipo: "usuario", usuarioId },
      entidade: "exportacao",
      entidadeId: linha.id,
      depois: { tipo: filtros.tipo, formato: filtros.formato, de: trecho.de, ate: trecho.ate },
      origem,
    });
    return linha.id;
  });
}

async function registrarFalha({ base }: Pedido, e: unknown) {
  await transacao((tx) => tx.insert(exportacao).values({ ...base, status: "erro", erro: mensagemDoErro(e) })).catch(() => undefined);
}

async function exportarPlanilha(pedido: Pedido): Promise<ResultadoExportar> {
  try {
    const arquivo = await gerarArquivo(pedido.filtros, pedido.trecho, pedido.agora);
    if (!arquivo) return { ok: false, erro: "sem_dados" };
    const id = await registrarPronta(pedido, undefined);
    return { ok: true, id, nome: arquivo.nome, url: `/api/exportar/${id}` };
  } catch (e) {
    console.error("Exportar: falha ao gerar o arquivo", e);
    await registrarFalha(pedido, e);
    return { ok: false, erro: "falhou" };
  }
}

async function exportarPdf(pedido: Pedido): Promise<ResultadoExportar> {
  const { filtros, trecho, agora } = pedido;
  try {
    // Sem dado não há PDF (a folha sairia só com "Sem dados"): confere antes de chamar o serviço.
    const dados = await lerDadosDoRelatorio(trecho, { agora });
    if (montarRelatorio(dados, filtros, trecho).semDados) return { ok: false, erro: "sem_dados" };

    const id = randomUUID();
    const chave = await gerarPdfDoRelatorio({ id, filtros, trecho, agora });
    await registrarPronta(pedido, id, chave);
    return { ok: true, id, nome: nomeDoArquivo(filtros, trecho), url: `/api/exportar/${id}` };
  } catch (e) {
    // A mensagem de `FalhaDoPdf` já sai sem token; a de outros erros (banco, S3) não leva segredo.
    console.error("Exportar: falha ao gerar o PDF", e instanceof FalhaDoPdf ? `${e.motivo}: ${e.message}` : e);
    await registrarFalha(pedido, e);
    return { ok: false, erro: "pdf_falhou" };
  }
}
