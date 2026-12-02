"use server";
// RH · Exportar (SCRUM-81): confere `exigirRH()`, valida com zod, gera o arquivo, grava a linha em `exportacao` e
// o registro de ação, e devolve o endereço de download. Período sem dado = "sem_dados", sem arquivo e sem linha.
import { origemDaRequisicao } from "@/lib/auditoria/origem";
import { registrarAcao } from "@/lib/auditoria/registrar-acao";
import { exigirRH } from "@/lib/auth/acesso";
import { dbLeitura, transacao } from "@/lib/db/cliente";
import { exportacao, medida } from "@/lib/db/schema";
import { erroDosFiltros, type FiltrosExportar, resolverPeriodo } from "@/lib/dominio/exportar";
import { diaDe } from "@/lib/dominio/tempo";
import { gerarArquivo } from "@/lib/exportar/gerar";
import { entradaExportar } from "@/lib/validacao/exportar";

export type ResultadoExportar =
  | { ok: true; id: string; nome: string; url: string }
  | { ok: false; erro: "dado_invalido" | "sem_setor" | "datas_invalidas" | "sem_dados" | "pdf_indisponivel" | "falhou" };

export async function gerarExportacao(dados: unknown): Promise<ResultadoExportar> {
  const { usuarioId } = await exigirRH();
  const lido = entradaExportar.safeParse(dados);
  if (!lido.success) return { ok: false, erro: "dado_invalido" };
  const filtros: FiltrosExportar = lido.data;
  const invalido = erroDosFiltros(filtros);
  if (invalido) return { ok: false, erro: invalido };
  if (filtros.formato === "pdf") return { ok: false, erro: "pdf_indisponivel" };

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

  try {
    const arquivo = await gerarArquivo(filtros, trecho, agora);
    if (!arquivo) return { ok: false, erro: "sem_dados" };
    const id = await transacao(async (tx) => {
      const [linha] = await tx.insert(exportacao).values({ ...base, status: "pronto" }).returning({ id: exportacao.id });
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
    return { ok: true, id, nome: arquivo.nome, url: `/api/exportar/${id}` };
  } catch (e) {
    console.error("Exportar: falha ao gerar o arquivo", e);
    await transacao((tx) =>
      tx.insert(exportacao).values({ ...base, status: "erro", erro: e instanceof Error ? e.message.slice(0, 500) : "erro" }),
    ).catch(() => undefined);
    return { ok: false, erro: "falhou" };
  }
}
