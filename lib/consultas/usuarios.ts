// Lista de Admin › Usuários (SCRUM-43). Sem cache (o último acesso muda a cada login). Só de servidor.
// Não confere papel: a página chama `paginaExigeAdmin()` antes. Nunca lê o hash da senha.
import { asc, desc } from "drizzle-orm";
import type { Tx } from "../auth/banco";
import { dbLeitura } from "../db/cliente";
import { usuario } from "../db/schema";

export type LinhaUsuario = {
  id: string;
  nome: string;
  papel: "rh" | "admin";
  ultimoAcessoEm: Date | null;
  ativo: boolean;
};

/** Ativos primeiro, depois por nome. */
export async function adminUsuarios(leitor: Pick<Tx, "select"> = dbLeitura()): Promise<LinhaUsuario[]> {
  return leitor
    .select({
      id: usuario.id,
      nome: usuario.nome,
      papel: usuario.papel,
      ultimoAcessoEm: usuario.ultimoAcessoEm,
      ativo: usuario.ativo,
    })
    .from(usuario)
    .orderBy(desc(usuario.ativo), asc(usuario.nome));
}
