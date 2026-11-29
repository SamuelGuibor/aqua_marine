// Valores de exemplo do Histórico da Montagem (SCRUM-64) para a galeria.
import type { VistaHistoricoProps } from "@/components/historico/comum";

import { AGORA_MON, DIAS_MONTAGEM } from "./historico-dados";
import { semDados, vista } from "./historico";

export const histMontagem = {
  padrao: vista("mon", DIAS_MONTAGEM, AGORA_MON),
  alerta: vista("mon", DIAS_MONTAGEM, AGORA_MON, "7d", null, { diaInicial: "2026-11-06" }),
  "lancado-rh": vista("mon", DIAS_MONTAGEM, AGORA_MON, "7d", null, { diaInicial: "2026-11-05" }),
  "medida-3m": vista("mon", DIAS_MONTAGEM, AGORA_MON, "7d", 3),
  "sem-revisar": vista("mon", DIAS_MONTAGEM.filter((d) => !d.fechadaComZero), AGORA_MON),
  "medida-sem-dia": vista("mon", DIAS_MONTAGEM, AGORA_MON, "7d", 5),
  exportado: vista("mon", DIAS_MONTAGEM, AGORA_MON, "7d", null, { arquivoGerado: "historico-montagem_7d_todas.csv" }),
  carregando: semDados("carregando", "2026-11-10"),
  erro: semDados("erro", "2026-11-10"),
} satisfies Record<string, VistaHistoricoProps>;
