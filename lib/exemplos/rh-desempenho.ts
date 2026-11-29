// Valores de exemplo do RH · Desempenho (SCRUM-70 a 73), dos quadros RH2-Desempenho-*: novembro de 2026, 5 dias com
// produção (03, 04, 05, 06 e 09/11), hoje 10/11 às 09:49. Montados por `montarDesempenho` sobre os dias de exemplo
// (lib/exemplos/desempenho-dados.ts), sem banco: a galeria passa pelas mesmas contas da consulta.
import type { GaleriaDesempenhoProps } from "@/components/vistas/GaleriaDesempenho";
import { montarDesempenho, montarRegistro, type RegistroDoDia } from "@/lib/dominio/desempenho";
import type { EstadoDe } from "@/lib/telas/registro";

import { entradaDoExemplo, entradaDoRegistroExemplo, HOJE_DESEMPENHO, mesCheio } from "./desempenho-dados";

export const RELOGIO_DESEMPENHO = "09:49";

const mes = montarDesempenho(entradaDoExemplo("mes"));
const sete = montarDesempenho(entradaDoExemplo("7d"));
const vazio = montarDesempenho(entradaDoExemplo("mes", { dias: { inj: [], mon: [], tes: [] } }));
const cheio = montarDesempenho(entradaDoExemplo("mes", { dias: mesCheio(), hoje: "2026-11-28", agora: "2026-11-28T12:49:00.000Z" }));

const registro = (r: RegistroDoDia, podeCorrigir = true) => ({ estado: "pronto" as const, registro: r, podeCorrigir });
const regInj = montarRegistro(entradaDoRegistroExemplo("inj", "2026-11-09"));
const regMon = montarRegistro(entradaDoRegistroExemplo("mon", "2026-11-09"));
const regTes = montarRegistro(entradaDoRegistroExemplo("tes", "2026-11-09"));
const regVazio = montarRegistro(entradaDoRegistroExemplo("inj", "2026-11-05", { dias: { inj: [], mon: [], tes: [] } }));
const regCorrigido = montarRegistro(
  entradaDoRegistroExemplo("mon", "2026-11-05", {
    correcoes: [
      {
        id: "c-1",
        tipo: "correcao",
        usuario: "Gustavo",
        criadoEm: "2026-11-06T11:20:00.000Z",
        motivo: "Toques do Daniel esquecidos no fim do dia",
        antes: { "Daniel · 3 m · montadas": 80 },
        depois: { "Daniel · 3 m · montadas": 83 },
      },
    ],
  }),
);
// Dia fechado com zero, ainda não revisado (o alerta "revisar fechamento" do Histórico da Montagem).
const regZero: RegistroDoDia = { ...regVazio, setorId: "mon", chave: "mon-0511", semDados: false, fechadoComZero: true, paraRevisar: true, origens: ["Tablet Montagem"] };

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
  // SCRUM-73: registro aberto (painel no PC e no tablet, tela cheia no celular) e a correção.
  "registro-inj": base({ registro: "inj-0911", estadoRegistro: registro(regInj) }),
  "registro-mon": base({ registro: "mon-0911", estadoRegistro: registro(regMon) }),
  "registro-tes": base({ registro: "tes-0911", estadoRegistro: registro(regTes) }),
  "registro-vazio": base({ registro: "inj-0511", estadoRegistro: registro(regVazio) }),
  "registro-corrigido": base({ registro: "mon-0511", estadoRegistro: registro(regCorrigido) }),
  "registro-rh": base({ registro: "inj-0911", estadoRegistro: registro(regInj, false) }),
  "registro-carregando": base({ registro: "inj-0911", estadoRegistro: { estado: "carregando" } }),
  "registro-revisar": base({ registro: "mon-0511", estadoRegistro: registro(regZero) }),
  corrigir: base({ registro: "inj-0911", estadoRegistro: registro(regInj), formularioInicial: true }),
  "corrigir-erro": base({ registro: "tes-0911", estadoRegistro: registro(regTes), formularioInicial: true, erroMotivoInicial: true }),
  lancar: base({ registro: "inj-0511", estadoRegistro: registro(regVazio), formularioInicial: true }),
};
