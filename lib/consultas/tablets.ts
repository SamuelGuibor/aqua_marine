// Lista de Admin › Tablets (SCRUM-36/41). Em cache com a tag `config:tablets`: as ações de admin
// chamam `updateTag` e as rotas do aparelho `revalidateTag`. Sem cookies() aqui dentro.
// Não confere papel: a página chama `paginaExigeAdmin()` antes. Só de servidor.
import { and, asc, eq, isNull } from "drizzle-orm";
import { cacheTag } from "next/cache";
import type { Tx } from "../auth/banco";
import { dbLeitura } from "../db/cliente";
import { setor, tablet, tabletVinculo } from "../db/schema";
import { situacao, type SetorId } from "../dominio/tablets";

export type LinhaTablet = {
  id: string;
  nome: string;
  setorId: SetorId | null;
  setorNome: string | null;
  codigo: string;
  situacao: "Vinculado" | "Aguardando vínculo";
};

/** Não arquivados, na ordem de criação. A situação é derivada: existe vínculo ativo ou não. */
export async function linhasDeTablets(leitor: Pick<Tx, "select">): Promise<LinhaTablet[]> {
  const linhas = await leitor
    .select({
      id: tablet.id,
      nome: tablet.nome,
      setorId: tablet.setorId,
      setorNome: setor.nome,
      codigo: tablet.codigo,
      vinculoId: tabletVinculo.id,
    })
    .from(tablet)
    .leftJoin(setor, eq(setor.id, tablet.setorId))
    .leftJoin(tabletVinculo, and(eq(tabletVinculo.tabletId, tablet.id), isNull(tabletVinculo.revogadoEm)))
    .where(isNull(tablet.arquivadoEm))
    .orderBy(asc(tablet.criadoEm), asc(tablet.codigoSeq));
  return linhas.map(({ vinculoId, setorId, ...linha }) => ({
    ...linha,
    setorId: setorId as SetorId | null,
    situacao: situacao(vinculoId !== null),
  }));
}

export async function adminTablets(): Promise<LinhaTablet[]> {
  "use cache";
  cacheTag("config:tablets");
  return linhasDeTablets(dbLeitura());
}
