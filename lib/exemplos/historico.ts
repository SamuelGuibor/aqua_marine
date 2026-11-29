// Valores de exemplo do Histórico da Injetora (SCRUM-63) e as funções que os de Montagem e Teste usam, para a galeria: os dias de historico-dados.ts passam pela
// mesma conta da tela de verdade (`montarHistorico`), por estado.
import type { VistaHistoricoProps } from "@/components/historico/comum";
import { montarHistorico, type Periodo, resolverPeriodo } from "../dominio/historico";
import type { SetorId } from "../dominio/tablets";
import { diaDe } from "../dominio/tempo";

import {
  AGORA_INJ_HOJE,
  AGORA_INJ_TES,
  dadosDoExemplo,
  type DiaExemplo,
  DIAS_INJETORA,
  HOJE_INJETORA,
} from "./historico-dados";

export function vista(
  setor: SetorId,
  dias: readonly DiaExemplo[],
  agora: string,
  periodo: Periodo = "7d",
  medida: number | null = null,
  extra: Partial<VistaHistoricoProps> = {},
): VistaHistoricoProps {
  const hoje = diaDe(agora);
  const { de, ate } = resolverPeriodo(periodo, hoje);
  return {
    periodo,
    medida,
    historico: montarHistorico(dadosDoExemplo(setor, dias, { de, ate, hoje, agora }), medida),
    estado: "pronto",
    hoje,
    ...extra,
  };
}

export const semDados = (estado: "carregando" | "erro", hoje: string): VistaHistoricoProps => ({
  periodo: "7d",
  medida: null,
  historico: null,
  estado,
  hoje,
});

export const histInjetora = {
  padrao: vista("inj", DIAS_INJETORA, AGORA_INJ_TES),
  "medida-3m": vista("inj", DIAS_INJETORA, AGORA_INJ_TES, "7d", 3),
  "medida-sem-dia": vista("inj", DIAS_INJETORA, AGORA_INJ_TES, "7d", 5),
  "sem-dias": vista("inj", [], AGORA_INJ_TES, "hoje"),
  hoje: vista("inj", [HOJE_INJETORA, ...DIAS_INJETORA], AGORA_INJ_HOJE),
  exportado: vista("inj", DIAS_INJETORA, AGORA_INJ_TES, "7d", null, { arquivoGerado: "historico-injetora_7d_todas.csv" }),
  fechado: vista("inj", DIAS_INJETORA, AGORA_INJ_TES, "7d", null, { diaInicial: "nenhum" }),
  carregando: semDados("carregando", "2026-11-09"),
  erro: semDados("erro", "2026-11-09"),
} satisfies Record<string, VistaHistoricoProps>;

