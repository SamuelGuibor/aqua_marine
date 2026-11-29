// Valores de exemplo do Histórico do Teste & Embalagem (SCRUM-65) para a galeria.
import type { VistaHistTesteProps } from "@/components/vistas/VistaHistTeste";
import type { Periodo } from "../dominio/historico";

import {
  AGORA_INJ_TES,
  AGORA_TES_HOJE,
  type DiaExemplo,
  DIA_TESTE_02,
  DIAS_TESTE,
  DIAS_TESTE_OUTUBRO,
  HOJE_TESTE,
} from "./historico-dados";
import { semDados, vista } from "./historico";

const TODOS_TESTE = [HOJE_TESTE, ...DIAS_TESTE, DIA_TESTE_02, ...DIAS_TESTE_OUTUBRO];
const SEM_HOJE_TESTE = [...DIAS_TESTE, DIA_TESTE_02, ...DIAS_TESTE_OUTUBRO];

const teste = (
  dias: readonly DiaExemplo[],
  agora: string,
  periodo: Periodo = "7d",
  medida: number | null = null,
  extra: Partial<VistaHistTesteProps> = {},
): VistaHistTesteProps => ({ ...vista("tes", dias, agora, periodo, medida), busca: "", ...extra });

export const histTeste = {
  padrao: teste(SEM_HOJE_TESTE, AGORA_INJ_TES),
  "30-dias": teste(SEM_HOJE_TESTE, AGORA_INJ_TES, "30d"),
  "busca-sexta": teste(SEM_HOJE_TESTE, AGORA_INJ_TES, "30d", null, { busca: "sex" }),
  "busca-21": teste(SEM_HOJE_TESTE, AGORA_INJ_TES, "30d", null, { busca: "21" }),
  "busca-sem-achado": teste(SEM_HOJE_TESTE, AGORA_INJ_TES, "mes", null, { busca: "xx" }),
  hoje: teste(TODOS_TESTE, AGORA_TES_HOJE, "hoje"),
  "mes-com-hoje": teste(TODOS_TESTE, AGORA_TES_HOJE, "mes"),
  "medida-3m": teste(SEM_HOJE_TESTE, AGORA_INJ_TES, "7d", 3),
  "medida-sem-dia": teste(SEM_HOJE_TESTE, AGORA_INJ_TES, "7d", 5),
  exportado: teste(SEM_HOJE_TESTE, AGORA_INJ_TES, "7d", null, { arquivoGerado: "historico-teste_7d_todas.csv" }),
  carregando: { ...semDados("carregando", "2026-11-09"), busca: "" },
  erro: { ...semDados("erro", "2026-11-09"), busca: "" },
} satisfies Record<string, VistaHistTesteProps>;
