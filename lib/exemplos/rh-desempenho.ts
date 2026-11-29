// Valores de exemplo do RH · Desempenho (SCRUM-70 a 73), dos quadros RH2-Desempenho-*: novembro de 2026, 5 dias com
// produção (03, 04, 05, 06 e 09/11), hoje 10/11 às 09:49. Montados por `montarDesempenho` sobre os dias de exemplo
// (lib/exemplos/desempenho-dados.ts), sem banco: a galeria passa pelas mesmas contas da consulta.
import type { GaleriaDesempenhoProps } from "@/components/vistas/GaleriaDesempenho";
import { montarDesempenho } from "@/lib/dominio/desempenho";
import type { EstadoDe } from "@/lib/telas/registro";

import { entradaDoExemplo, HOJE_DESEMPENHO, mesCheio } from "./desempenho-dados";

export const RELOGIO_DESEMPENHO = "09:49";

const mes = montarDesempenho(entradaDoExemplo("mes"));
const sete = montarDesempenho(entradaDoExemplo("7d"));
const vazio = montarDesempenho(entradaDoExemplo("mes", { dias: { inj: [], mon: [], tes: [] } }));
const cheio = montarDesempenho(entradaDoExemplo("mes", { dias: mesCheio(), hoje: "2026-11-28", agora: "2026-11-28T12:49:00.000Z" }));

const base = (extra: Partial<GaleriaDesempenhoProps> = {}): GaleriaDesempenhoProps => ({
  hoje: HOJE_DESEMPENHO,
  estado: "pronto",
  porPeriodo: { mes, "7d": sete },
  relogioFixo: RELOGIO_DESEMPENHO,
  ...extra,
});

export const rhDesempenho: Record<EstadoDe<"rh-desempenho">, GaleriaDesempenhoProps> = {
  padrao: base(),
  "sete-dias": base({ filtros: { periodo: "7d" } }),
  "medida-3": base({ filtros: { medida: 3 } }),
  "setor-mon": base({ filtros: { setor: "mon" } }),
  operadora: base({ filtros: { operadora: "Maiara", origem: "Lançado pela Administração" } }),
  "mais-filtros": base({ maisInicial: true }),
  folha: base({ filtros: { periodo: "7d", medida: 3 }, folhaInicial: true }),
  dica: base({ dicaInicial: "perdas" }),
  hoje: base({ filtros: { periodo: "hoje" } }),
  trimestre: base({ filtros: { periodo: "tri" } }),
  vazio: base({ porPeriodo: { mes: vazio } }),
  carregando: base({ estado: "carregando", porPeriodo: {} }),
  erro: base({ estado: "erro", porPeriodo: {} }),
  "mes-cheio": base({ hoje: "2026-11-28", porPeriodo: { mes: cheio } }),
  // SCRUM-71: dia tocado no gráfico e filtro de origem na matriz.
  "dia-0911": base({ filtros: { dia: "2026-11-09" } }),
  "origem-adm": base({ filtros: { origem: "Lançado pela Administração", medida: 3 } }),
  // SCRUM-72: aba da Composição no celular.
  "aba-operadoras": base({ filtros: { aba: "ops", operadora: "Helena" } }),
};
