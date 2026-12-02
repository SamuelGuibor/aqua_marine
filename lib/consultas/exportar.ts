// Leitura dos dados de um relatório do Exportar (SCRUM-81): os mesmos históricos, extras e configuração do
// Desempenho (SCRUM-69/70), só que num trecho livre, mais os movimentos de estoque (SCRUM-58) e as ações de
// fechamento (SCRUM-33). Sem cache: o arquivo é pedido uma vez por clique.
import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { dbLeitura } from "../db/cliente";
import { estoqueMovimento, medida, ordemProducao, registroAcao, usuario } from "../db/schema";
import { montarDesempenho } from "../dominio/desempenho";
import {
  ACOES_DE_FECHAMENTO,
  type AcaoDeFechamento,
  type DadosDoRelatorio,
  type MovimentoDeEstoque,
} from "../dominio/exportar";
import { somarDias } from "../dominio/historico";
import type { SetorId } from "../dominio/tablets";
import { diaDe } from "../dominio/tempo";
import type { Leitor } from "./agora";
import { lerConfiguracao, lerExtras } from "./desempenho";
import { historicoDoSetor } from "./historico";

const hora = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);

export type OpcoesLeitura = { agora?: Date; db?: Leitor & Pick<ReturnType<typeof dbLeitura>, "select"> };

/** Tudo o que os cinco tipos de relatório usam, para o trecho `de`..`ate` (ambos incluídos, `ate` antes de hoje). */
export async function lerDadosDoRelatorio(
  trecho: { de: string; ate: string },
  { agora = new Date(), db = dbLeitura() }: OpcoesLeitura = {},
): Promise<DadosDoRelatorio> {
  const hojeReal = diaDe(agora);
  const hoje = somarDias(trecho.ate, 1) < hojeReal ? somarDias(trecho.ate, 1) : hojeReal;
  const relogio = hoje === hojeReal ? agora : new Date(`${hoje}T12:00:00-03:00`);
  const doSetor = (s: SetorId) => historicoDoSetor(s, trecho.de, trecho.ate, null, { agora: relogio, db });
  const quem = alias(usuario, "quem_exportar");
  const [inj, mon, tes, extras, config, medidas, movimentos, acoes] = await Promise.all([
    doSetor("inj"),
    doSetor("mon"),
    doSetor("tes"),
    lerExtras(trecho.de, trecho.ate, db),
    lerConfiguracao(hoje, trecho.ate, db),
    db.select({ id: medida.id, comprimentoM: medida.comprimentoM }).from(medida),
    db
      .select({
        ocorridoEm: estoqueMovimento.ocorridoEm,
        tipo: estoqueMovimento.tipo,
        medidaId: estoqueMovimento.medidaId,
        pacotes: estoqueMovimento.pacotes,
        placas: estoqueMovimento.placas,
        reservado: estoqueMovimento.reservado,
        opNumero: ordemProducao.numero,
      })
      .from(estoqueMovimento)
      .leftJoin(ordemProducao, eq(ordemProducao.id, estoqueMovimento.opId))
      .where(
        and(
          gte(estoqueMovimento.ocorridoEm, new Date(`${trecho.de}T00:00:00-03:00`)),
          lt(estoqueMovimento.ocorridoEm, new Date(`${somarDias(trecho.ate, 1)}T00:00:00-03:00`)),
        ),
      ),
    db
      .select({
        ocorridoEm: registroAcao.ocorridoEm,
        acao: registroAcao.acao,
        usuario: quem.nome,
        ator: registroAcao.ator,
        antes: registroAcao.antes,
        depois: registroAcao.depois,
      })
      .from(registroAcao)
      .leftJoin(quem, eq(quem.id, registroAcao.usuarioId))
      .where(
        and(
          inArray(registroAcao.acao, ACOES_DE_FECHAMENTO),
          gte(registroAcao.ocorridoEm, new Date(`${trecho.de}T00:00:00-03:00`)),
          lt(registroAcao.ocorridoEm, new Date(`${somarDias(trecho.ate, 1)}T00:00:00-03:00`)),
        ),
      ),
  ]);

  const comprimentos = new Map(medidas.map((m) => [Number(m.id), Number(m.comprimentoM)]));
  const desempenho = montarDesempenho({ periodo: "mes", hoje, historicos: { inj, mon, tes }, extras, config, trecho });
  const setorDe = (j: unknown): string | null => {
    const o = (j ?? {}) as Record<string, unknown>;
    const v = o.setorId ?? o.setor;
    return typeof v === "string" ? v : null;
  };
  return {
    desempenho,
    historicos: { inj, mon, tes },
    extras,
    medidas: comprimentos,
    movimentos: movimentos.map(
      (m): MovimentoDeEstoque => ({
        dia: diaDe(m.ocorridoEm),
        tipo: m.tipo,
        medida: comprimentos.get(Number(m.medidaId)) ?? Number(m.medidaId),
        pacotes: Number(m.pacotes),
        placas: Number(m.placas),
        reservado: Number(m.reservado),
        op: m.opNumero === null ? null : `OP ${m.opNumero}`,
      }),
    ),
    acoes: acoes.map(
      (a): AcaoDeFechamento => ({
        dia: diaDe(a.ocorridoEm),
        hora: hora(a.ocorridoEm),
        acao: a.acao,
        quem: a.usuario ?? (a.ator === "tablet" ? "Tablet" : a.ator === "botao" ? "Botão" : "Sistema"),
        entidade: null,
        setor: setorDe(a.depois) ?? setorDe(a.antes),
      }),
    ),
    metaDoMes: trecho.de === `${hojeReal.slice(0, 7)}-01` && trecho.ate === somarDias(hojeReal, -1),
  };
}
