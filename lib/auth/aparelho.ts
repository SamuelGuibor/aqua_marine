// Regras do aparelho vinculado (SCRUM-36): achar o vínculo pelo token, vincular e "Usar outro ID".
// Recebem o `tx` (Neon ou PGlite) e não importam o Next, para o teste rodar sem servidor.
import { and, eq, isNull } from "drizzle-orm";
import { registrarAcao, type Origem } from "../auditoria/registrar-acao";
import { setor, tablet, tabletVinculo } from "../db/schema";
import { avaliarVinculo, deveAtualizarAcesso, normalizarCodigo, type SetorId } from "../dominio/tablets";
import type { Tx } from "./banco";
import { anotarTentativa, chaveDoEndereco, enderecoBloqueado } from "./limite";
import { gerarTokenDoTablet, hashDoToken } from "./token-tablet";

export { COOKIE_TABLET, VALIDADE_COOKIE_TABLET_S } from "./cookies";

export type TabletDoAparelho = {
  tabletId: string;
  vinculoId: string;
  nome: string;
  codigo: string;
  setorId: SetorId | null;
  setorNome: string | null;
  modo: "setor" | "tv";
};

/** O token do `Authorization: Bearer`, se houver. */
export function tokenDoCabecalho(valor: string | null | undefined): string | null {
  const achado = valor?.match(/^Bearer\s+(\S+)\s*$/i);
  return achado ? achado[1] : null;
}

/**
 * O aparelho dono do token, ou nulo se o token não existe, foi revogado ou é de tablet arquivado.
 * Grava `ultimo_acesso_em` no máximo uma vez por minuto (`gravar` recebe o update, para quem lê
 * pelo HTTP abrir a transação só quando precisa).
 */
export async function tabletDoToken(
  leitor: Pick<Tx, "select">,
  token: string | null | undefined,
  agora: Date,
  gravarAcesso?: (vinculoId: string) => Promise<void>,
): Promise<TabletDoAparelho | null> {
  if (!token) return null;
  const [linha] = await leitor
    .select({
      vinculoId: tabletVinculo.id,
      ultimoAcessoEm: tabletVinculo.ultimoAcessoEm,
      revogadoEm: tabletVinculo.revogadoEm,
      tabletId: tablet.id,
      nome: tablet.nome,
      codigo: tablet.codigo,
      modo: tablet.modo,
      setorId: tablet.setorId,
      setorNome: setor.nome,
      arquivadoEm: tablet.arquivadoEm,
    })
    .from(tabletVinculo)
    .innerJoin(tablet, eq(tablet.id, tabletVinculo.tabletId))
    .leftJoin(setor, eq(setor.id, tablet.setorId))
    .where(eq(tabletVinculo.tokenHash, hashDoToken(token)))
    .limit(1);

  if (!linha || !avaliarVinculo(linha)) return null;
  if (gravarAcesso && deveAtualizarAcesso(linha.ultimoAcessoEm, agora)) {
    await gravarAcesso(linha.vinculoId);
  }
  return {
    tabletId: linha.tabletId,
    vinculoId: linha.vinculoId,
    nome: linha.nome,
    codigo: linha.codigo,
    setorId: linha.setorId as SetorId | null,
    setorNome: linha.setorNome,
    modo: linha.modo,
  };
}

export async function gravarAcessoDoVinculo(tx: Pick<Tx, "update">, vinculoId: string, agora: Date) {
  await tx.update(tabletVinculo).set({ ultimoAcessoEm: agora }).where(eq(tabletVinculo.id, vinculoId));
}

export type ResultadoVincular =
  | {
      ok: true;
      token: string;
      tablet: { id: string; nome: string; codigo: string; setorId: SetorId | null; setorNome: string | null };
    }
  | { ok: false; erro: "sem_sessao" | "nao_encontrado" | "muitas_tentativas" };

/**
 * Vincula o aparelho ao cadastro do código. Exige sessão (`usuarioId`); pedido sem sessão ou com
 * código que não existe conta como tentativa errada do endereço (limite de 10 em 15 min).
 * Um aparelho ativo por cadastro: o vínculo anterior é revogado com `substituido`.
 * O banco guarda só o hash; o token volta uma vez, para o cookie e para o aparelho guardar.
 */
export async function vincularAparelho(
  tx: Tx,
  {
    codigo,
    usuarioId,
    origem = {},
    agora = new Date(),
  }: { codigo: string; usuarioId: string | null; origem?: Origem; agora?: Date },
): Promise<ResultadoVincular> {
  const chave = chaveDoEndereco(origem.ip);
  if (await enderecoBloqueado(tx, "vinculo", chave, agora)) {
    await anotarTentativa(tx, "vinculo", chave, false, agora);
    return { ok: false, erro: "muitas_tentativas" };
  }
  if (!usuarioId) {
    await anotarTentativa(tx, "vinculo", chave, false, agora);
    return { ok: false, erro: "sem_sessao" };
  }

  const [cadastro] = await tx
    .select({
      id: tablet.id,
      nome: tablet.nome,
      codigo: tablet.codigo,
      setorId: tablet.setorId,
      setorNome: setor.nome,
    })
    .from(tablet)
    .leftJoin(setor, eq(setor.id, tablet.setorId))
    .where(and(eq(tablet.codigo, normalizarCodigo(codigo)), isNull(tablet.arquivadoEm)))
    .limit(1)
    // Trava o cadastro: dois aparelhos vinculando ao mesmo tempo não ficam os dois ativos.
    .for("update", { of: tablet });
  if (!cadastro) {
    await anotarTentativa(tx, "vinculo", chave, false, agora);
    return { ok: false, erro: "nao_encontrado" };
  }

  const substituidos = await tx
    .update(tabletVinculo)
    .set({ revogadoEm: agora, revogadoMotivo: "substituido" })
    .where(and(eq(tabletVinculo.tabletId, cadastro.id), isNull(tabletVinculo.revogadoEm)))
    .returning({ id: tabletVinculo.id });

  const token = gerarTokenDoTablet();
  const [novo] = await tx
    .insert(tabletVinculo)
    .values({
      tabletId: cadastro.id,
      tokenHash: hashDoToken(token),
      vinculadoEm: agora,
      vinculadoPor: usuarioId,
      userAgent: origem.userAgent ?? null,
      ultimoAcessoEm: agora,
    })
    .returning({ id: tabletVinculo.id });

  await anotarTentativa(tx, "vinculo", chave, true, agora);
  await registrarAcao(tx, {
    acao: "tablet.vinculado",
    ator: { tipo: "usuario", usuarioId },
    entidade: "tablet",
    entidadeId: cadastro.id,
    antes: substituidos.length ? { vinculo_id: substituidos[0].id } : null,
    depois: {
      vinculo_id: novo.id,
      ...(substituidos.length ? { revogado_motivo: "substituido" } : {}),
    },
    origem,
  });

  return {
    ok: true,
    token,
    tablet: {
      id: cadastro.id,
      nome: cadastro.nome,
      codigo: cadastro.codigo,
      setorId: cadastro.setorId as SetorId | null,
      setorNome: cadastro.setorNome,
    },
  };
}

/** "Usar outro ID": o próprio aparelho revoga o seu vínculo. */
export async function desvincularAparelho(
  tx: Tx,
  { aparelho, origem = {}, agora = new Date() }: { aparelho: TabletDoAparelho; origem?: Origem; agora?: Date },
): Promise<void> {
  const revogados = await tx
    .update(tabletVinculo)
    .set({ revogadoEm: agora, revogadoMotivo: "usar_outro_id" })
    .where(and(eq(tabletVinculo.id, aparelho.vinculoId), isNull(tabletVinculo.revogadoEm)))
    .returning({ id: tabletVinculo.id });
  if (!revogados.length) return;
  await registrarAcao(tx, {
    acao: "tablet.desvinculado",
    ator: { tipo: "tablet", tabletId: aparelho.tabletId },
    entidade: "tablet",
    entidadeId: aparelho.tabletId,
    antes: { vinculo_id: aparelho.vinculoId },
    depois: { revogado_motivo: "usar_outro_id" },
    origem,
  });
}
