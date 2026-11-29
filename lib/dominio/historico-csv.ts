// Arquivo CSV do histórico (SCRUM-62): o mesmo recorte da tela (período e medida, sem a busca de dia), para abrir no
// Excel em português sem ajuste: separador `;`, UTF-8 com BOM, decimal com vírgula, uma linha de cabeçalho e uma linha
// por dia × medida (Montagem: dia × medida × operadora × mesa). Puro.
import { formatarDataCompleta, formatarHora } from "../formatar";
import type { DiaDoHistorico, HistoricoDoSetor } from "./historico";
import type { SetorId } from "./tablets";

type Celula = string | number | boolean | null;

const BOM = "﻿";
const SEP = ";";
const FIM_DE_LINHA = "\r\n";

/** Célula em texto: número com vírgula decimal, booleano sim/não, vazio sem valor, aspas quando precisa. */
export function celula(v: Celula): string {
  if (v === null) return "";
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (typeof v === "number") return Number.isFinite(v) ? String(Math.round(v * 100) / 100).replace(".", ",") : "";
  return /[";\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
}

const COMUNS = [
  "Data",
  "Dia da semana",
  "Em andamento",
  "Início",
  "Término",
  "T. produtivo (min)",
  "T. parado (min)",
  "Meta do dia",
  "Valor do dia para a meta",
  "Origem",
  "Sem horário",
  "Fechado com zero",
  "Medida (m)",
];

const DO_SETOR: Record<SetorId, string[]> = {
  inj: ["Placas boas", "Perdidas", "Vazios", "Ciclos", "Eficiência (%)", "Área (m²)"],
  mon: ["Operadora", "Mesa", "Montadas", "Área (m²)", "Operadoras no dia", "Ritmo (placas/h)"],
  tes: [
    "Testadas",
    "Embaladas",
    "Pacotes",
    "Defeitos caninho",
    "Defeitos cabeçote",
    "Perda (%)",
    "Área (m²)",
    "Ritmo (testadas/h)",
  ],
};

export function cabecalhoDoCsv(setor: SetorId): string[] {
  return [...COMUNS, ...DO_SETOR[setor]];
}

function comunsDoDia(d: DiaDoHistorico, medida: number | null): Celula[] {
  return [
    formatarDataCompleta(d.dia),
    d.semana,
    d.emAndamento,
    d.inicio ? formatarHora(d.inicio) : null,
    d.termino ? formatarHora(d.termino) : null,
    d.produtivoMin,
    d.paradoMin,
    d.meta,
    d.valorDoDia,
    d.origens.join(" + "),
    d.semHorario,
    d.fechadoComZero,
    medida,
  ];
}

/** As linhas de dados (sem o cabeçalho), na ordem da tela. */
export function linhasDoCsv(h: HistoricoDoSetor): Celula[][] {
  const vale = (m: number) => h.medida === null || m === h.medida;
  const vazias = (n: number): Celula[] => Array.from({ length: n }, () => null);
  const linhas: Celula[][] = [];
  for (const d of h.dias) {
    const antes = len(linhas);
    if (h.setorId === "inj" && d.injetora) {
      for (const p of d.injetora.porMedida.filter((x) => vale(x.medida))) {
        linhas.push([...comunsDoDia(d, p.medida), p.boas, p.perdidas, p.vazios, p.ciclos, p.eficiencia, p.areaM2]);
      }
    } else if (h.setorId === "tes" && d.teste) {
      for (const p of d.teste.porMedida.filter((x) => vale(x.medida))) {
        linhas.push([
          ...comunsDoDia(d, p.medida),
          p.testadas,
          p.embaladas,
          p.pacotes,
          p.caninho,
          p.cabecote,
          p.perdaPct,
          p.areaM2,
          d.ritmo,
        ]);
      }
    } else if (h.setorId === "mon" && d.montagem) {
      const operadoras = d.montagem.doDia.operadoras;
      for (const m of d.montagem.porMedida.filter((x) => vale(x.medida))) {
        const area = m.montadas ? m.areaM2 / m.montadas : 0;
        let semOperadora = m.montadas;
        for (const o of d.montagem.porOperadora) {
          for (const l of o.linhas.filter((x) => x.medida === m.medida)) {
            semOperadora -= l.placas;
            linhas.push([...comunsDoDia(d, m.medida), o.nome, l.mesa, l.placas, l.placas * area, operadoras, d.ritmo]);
          }
        }
        if (semOperadora !== 0) {
          linhas.push([...comunsDoDia(d, m.medida), null, null, semOperadora, semOperadora * area, operadoras, d.ritmo]);
        }
      }
    }
    // Dia sem produção por medida (fechado com zero): uma linha só, com os campos do dia.
    if (len(linhas) === antes) linhas.push([...comunsDoDia(d, null), ...vazias(DO_SETOR[h.setorId].length)]);
  }
  return linhas;
}

const len = (l: unknown[]) => l.length;

/** O arquivo inteiro (com BOM), ou `null` quando o período não tem nenhum dia (a rota responde 204). */
export function gerarCsv(h: HistoricoDoSetor): string | null {
  if (h.dias.length === 0) return null;
  const todas = [cabecalhoDoCsv(h.setorId), ...linhasDoCsv(h)];
  return BOM + todas.map((l) => l.map(celula).join(SEP)).join(FIM_DE_LINHA) + FIM_DE_LINHA;
}
