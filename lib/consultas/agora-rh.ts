// RH · Agora (SCRUM-67 e SCRUM-68): o `resumoAgora` de SCRUM-39 mais o detalhe que a tela do RH usa para
// filtrar por medida e montar os painéis dos setores (linhas do dia por tipo e medida, mesas, operadoras,
// lotes abertos, pausas da Injetora, fechamento do dia e estoque). Só de servidor, sem cache: lido a cada
// chamada. Não confere sessão: quem chama (`/api/agora?detalhe=rh` ou a página, atrás de <Suspense>) confere.
//
// A versão é a do resumo com a assinatura das metas (`~m270.270.270`): uma vigência nova do RH muda a tela
// sem subir `setor_estado.versao` (SCRUM-67 CA2), como `~m<meta>` no estado do setor.
import { type AnyColumn, and, count, eq, inArray, isNull, sql } from "drizzle-orm";

import { dbLeitura } from "../db/cliente";
import { estoqueMovimento, jornada, lote, medida, mesa, operadora, pausa, vMontagemDia, vProducaoDia } from "../db/schema";
import type { TipoRegistro } from "../dominio/producao";
import { versaoAindaVale } from "../dominio/setor-estado";
import type { SetorId } from "../dominio/tablets";
import { diaDe } from "../dominio/tempo";
import {
  type Leitor,
  lerDadosDoAgora,
  lerMetasDoDia,
  lerVersoes,
  type MetasDoDia,
  metaDoDia,
  montarResumo,
  ORDEM_SETORES,
  type ResumoAgora,
  type SemMudanca,
  versaoAgregada,
} from "./agora";
import { separarAssinatura } from "./setor";

export type MedidaDoAgora = { id: number; comprimentoM: number; areaM2: number; ordem: number };

/** Linha de `v_producao_dia` de hoje (um setor, um tipo, uma medida). */
export type LinhaDoAgora = { tipo: TipoRegistro; medidaId: number; quantidade: number; placas: number; ciclos: number };

/** Mesa ativa com a operadora e a medida atuais. */
export type MesaDoAgora = {
  id: string;
  numero: number;
  operadoraId: string | null;
  operadoraNome: string | null;
  medidaId: number | null;
};

/** Linha de `v_montagem_dia` de hoje (placas por mesa, operadora e medida). */
export type MontagemDoAgora = {
  mesaId: string | null;
  operadoraId: string | null;
  operadoraNome: string | null;
  medidaId: number;
  placas: number;
  ultimoEm: string;
};

export type DetalheAgora = {
  /** Medidas ativas, na ordem do cadastro. */
  medidas: MedidaDoAgora[];
  /** `v_producao_dia` de hoje, por setor. */
  linhas: Record<SetorId, LinhaDoAgora[]>;
  /** Medida do lote aberto (Injetora e Teste); `null` sem lote aberto. */
  lotes: { inj: number | null; tes: number | null };
  /** Pausas de hoje da Injetora (ISO), para o bloco TEMPO (`temposDoDia`). */
  pausasInjetora: { inicio: string; fim: string | null; planejada: boolean }[];
  /** Fechamento da jornada de hoje (ISO); `null` com o dia aberto. */
  fechadaEm: Record<SetorId, string | null>;
  mesas: MesaDoAgora[];
  montagem: MontagemDoAgora[];
  /** Uma linha por medida ativa: Σ pacotes e Σ placas do razão; `null` = nenhum movimento ("sem dados"). */
  estoque: { medidaId: number; pacotes: number | null; placas: number | null }[];
};

export type AgoraRH = ResumoAgora & { detalhe: DetalheAgora };

/** `m<inj>.<mon>.<tes>`: as metas do dia, que mudam sem subir a versão do setor. */
export function assinaturaDasMetas(metas: MetasDoDia): string {
  return `m${ORDEM_SETORES.map((s) => metaDoDia(s, metas)).join(".")}`;
}

const iso = (v: Date | string | null | undefined) => (v === null || v === undefined ? null : new Date(v).toISOString());
const soma = (coluna: AnyColumn) => sql<number>`coalesce(sum(${coluna}), 0)::int`.mapWith(Number);
const ehSetor = (id: string): id is SetorId => (ORDEM_SETORES as readonly string[]).includes(id);

/** Tudo o que o detalhe precisa, de hoje (dia civil em São Paulo). */
export async function lerDetalheDoAgora(dia: string, db: Leitor): Promise<DetalheAgora> {
  const [medidas, linhas, lotes, pausas, jornadas, mesas, montagem, estoque] = await Promise.all([
    db
      .select({ id: medida.id, comprimentoM: medida.comprimentoM, areaM2: medida.areaM2, ordem: medida.ordem })
      .from(medida)
      .where(eq(medida.ativa, true))
      .orderBy(medida.ordem),
    db
      .select({
        setorId: vProducaoDia.setorId,
        tipo: vProducaoDia.tipo,
        medidaId: vProducaoDia.medidaId,
        quantidade: vProducaoDia.quantidade,
        placas: vProducaoDia.placas,
        ciclos: vProducaoDia.ciclos,
      })
      .from(vProducaoDia)
      .where(eq(vProducaoDia.dia, dia)),
    db
      .select({ setorId: lote.setorId, medidaId: lote.medidaId })
      .from(lote)
      .where(and(inArray(lote.setorId, ["inj", "tes"]), isNull(lote.fechadoEm))),
    db
      .select({ inicio: pausa.inicio, fim: pausa.fim, planejada: pausa.planejada })
      .from(pausa)
      .where(and(eq(pausa.setorId, "inj"), eq(pausa.dia, dia))),
    db.select({ setorId: jornada.setorId, fechadaEm: jornada.fechadaEm }).from(jornada).where(eq(jornada.dia, dia)),
    db
      .select({
        id: mesa.id,
        numero: mesa.numero,
        operadoraId: mesa.operadoraId,
        operadoraNome: operadora.nome,
        medidaId: mesa.medidaId,
      })
      .from(mesa)
      .leftJoin(operadora, eq(operadora.id, mesa.operadoraId))
      .where(eq(mesa.ativa, true))
      .orderBy(mesa.numero),
    db
      .select({
        mesaId: vMontagemDia.mesaId,
        operadoraId: vMontagemDia.operadoraId,
        operadoraNome: operadora.nome,
        medidaId: vMontagemDia.medidaId,
        placas: vMontagemDia.placas,
        ultimoEm: vMontagemDia.ultimoEm,
      })
      .from(vMontagemDia)
      .leftJoin(operadora, eq(operadora.id, vMontagemDia.operadoraId))
      .where(eq(vMontagemDia.dia, dia)),
    db
      .select({
        medidaId: estoqueMovimento.medidaId,
        pacotes: soma(estoqueMovimento.pacotes),
        placas: soma(estoqueMovimento.placas),
        movimentos: count(),
      })
      .from(estoqueMovimento)
      .groupBy(estoqueMovimento.medidaId),
  ]);

  const porSetor: Record<SetorId, LinhaDoAgora[]> = { inj: [], mon: [], tes: [] };
  for (const l of linhas) {
    if (!ehSetor(l.setorId)) continue;
    porSetor[l.setorId].push({
      tipo: l.tipo,
      medidaId: Number(l.medidaId),
      quantidade: Number(l.quantidade),
      placas: Number(l.placas),
      ciclos: Number(l.ciclos),
    });
  }
  const fechadaEm: Record<SetorId, string | null> = { inj: null, mon: null, tes: null };
  for (const j of jornadas) if (ehSetor(j.setorId)) fechadaEm[j.setorId] = iso(j.fechadaEm);
  const loteDe = (s: "inj" | "tes") => lotes.find((l) => l.setorId === s)?.medidaId ?? null;

  return {
    medidas: medidas.map((m) => ({ ...m, comprimentoM: Number(m.comprimentoM), areaM2: Number(m.areaM2) })),
    linhas: porSetor,
    lotes: { inj: loteDe("inj"), tes: loteDe("tes") },
    pausasInjetora: pausas.map((p) => ({ inicio: iso(p.inicio)!, fim: iso(p.fim), planejada: p.planejada })),
    fechadaEm,
    mesas,
    montagem: montagem.map((l) => ({ ...l, placas: Number(l.placas), ultimoEm: iso(l.ultimoEm)! })),
    estoque: medidas.map((m) => {
      const e = estoque.find((x) => x.medidaId === m.id);
      const tem = e && Number(e.movimentos) > 0;
      return { medidaId: m.id, pacotes: tem ? Number(e.pacotes) : null, placas: tem ? Number(e.placas) : null };
    }),
  };
}

/**
 * Para o polling do RH: com `v` igual à versão atual (versões dos setores, prazo da parada e metas) responde
 * `{ mudou: false }` depois de ler só `setor_estado` e `meta_setor`; senão, o resumo e o detalhe.
 */
export async function agoraDoRHSeMudou(
  v: string | null | undefined,
  agora: Date = new Date(),
  db: Leitor = dbLeitura(),
): Promise<AgoraRH | SemMudanca> {
  const dia = diaDe(agora);
  const [versoes, metas] = await Promise.all([lerVersoes(db), lerMetasDoDia(dia, db)]);
  const assinatura = assinaturaDasMetas(metas);
  const [vBase, vAssinatura] = separarAssinatura(v);
  if (vAssinatura === assinatura && versaoAindaVale(vBase, versaoAgregada(dia, versoes), agora)) return { mudou: false };
  const [dados, detalhe] = await Promise.all([lerDadosDoAgora(dia, versoes, db), lerDetalheDoAgora(dia, db)]);
  const resumo = montarResumo(dados, agora);
  return { ...resumo, versao: `${resumo.versao}~${assinatura}`, detalhe };
}

/** O resumo e o detalhe agora (para a primeira pintura da página). */
export async function agoraDoRH(agora: Date = new Date(), db: Leitor = dbLeitura()): Promise<AgoraRH> {
  return (await agoraDoRHSeMudou(null, agora, db)) as AgoraRH;
}
