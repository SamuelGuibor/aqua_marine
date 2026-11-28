// Formatação de números, medidas, durações e datas para a tela (pt-BR, fuso da fábrica).
// Lugar único da formatação (decisão do SCRUM-26, 28/11): as telas e as contas importam daqui.
// Funções puras: sem banco, sem `next/*`, sem relógio próprio.

import { FUSO } from "./dominio/calendario";
import { rotuloMedida } from "./dominio/medidas";
import { formatarDuracaoLonga as duracaoLonga } from "./dominio/tempo";

const numeros = new Map<number, Intl.NumberFormat>();

function formatoNumero(casas: number): Intl.NumberFormat {
  let formato = numeros.get(casas);
  if (!formato) {
    formato = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: casas });
    numeros.set(casas, formato);
  }
  return formato;
}

/** `1346 → "1.346"`; `1.5 → "1,5"` (com `casas` = 1). Sem casas: arredonda. */
export function formatarNumero(valor: number, casas = 0): string {
  if (!Number.isFinite(valor)) return "—";
  // `+ 0` tira o "-0".
  return formatoNumero(casas).format(valor + 0);
}

/** Fração para porcentagem: `0.971 → "97,1%"`, `0.28 → "28%"`. `null` → "—". */
export function formatarPorcentagem(fracao: number | null, casas = 1): string {
  if (fracao === null || !Number.isFinite(fracao)) return "—";
  return `${formatarNumero(fracao * 100, casas)}%`;
}

/** Valor já em 0 a 100 (como `pctMeta`): `28 → "28%"`, `86.25 → "86,3%"`. */
export function formatarPct(pct: number | null, casas = 1): string {
  if (pct === null || !Number.isFinite(pct)) return "—";
  return `${formatarNumero(pct, casas)}%`;
}

/** Medida de placa: curta `"3 m"`, longa `"3 m · 1,5 m²"` (área de lib/dominio/medidas). */
export function formatarMedida(metros: number, forma: "curta" | "longa" = "longa"): string {
  return forma === "curta" ? `${formatarNumero(metros, 1)} m` : rotuloMedida(metros);
}

/** Área em m²: `1.5 → "1,5 m²"`, `1346 → "1.346 m²"`. */
export function formatarArea(m2: number): string {
  return `${formatarNumero(m2, 1)} m²`;
}

/** Duração curta: `7 → "7min"`, `634 → "10h34"`, `60 → "1h00"`. */
export function formatarDuracao(minutos: number): string {
  const total = Math.max(0, Math.round(minutos));
  if (total < 60) return `${total}min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h}h${String(m).padStart(2, "0")}`;
}

/** Duração longa (tempo ativo): `141 → "2h 21min"`, `43 → "43min"`. */
export function formatarDuracaoLonga(minutos: number): string {
  return duracaoLonga(minutos);
}

const SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;
const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;

type PartesDoDia = { ano: number; mes: number; dia: number; semana: number };

/** Dia no fuso da fábrica. Texto `AAAA-MM-DD` (dia de produção) é lido como está, sem fuso. */
function partesDoDia(instante: Date | string): PartesDoDia {
  if (typeof instante === "string" && /^\d{4}-\d{2}-\d{2}$/.test(instante)) {
    const [ano, mes, dia] = instante.split("-").map(Number);
    return { ano, mes, dia, semana: new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay() };
  }
  const data = typeof instante === "string" ? new Date(instante) : instante;
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(data);
  const valor = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value);
  const ano = valor("year");
  const mes = valor("month");
  const dia = valor("day");
  return { ano, mes, dia, semana: new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay() };
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/** `"Terça, 10/11"` (fuso America/Sao_Paulo). */
export function formatarData(instante: Date | string): string {
  const { dia, mes, semana } = partesDoDia(instante);
  return `${SEMANA[semana]}, ${doisDigitos(dia)}/${doisDigitos(mes)}`;
}

/** `"ter 10/11"` (chip do dia no RH). */
export function formatarDataCurta(instante: Date | string): string {
  const { dia, mes, semana } = partesDoDia(instante);
  return `${SEMANA_CURTA[semana]} ${doisDigitos(dia)}/${doisDigitos(mes)}`;
}

/** `"10/11/2026"`. */
export function formatarDataCompleta(instante: Date | string): string {
  const { ano, dia, mes } = partesDoDia(instante);
  return `${doisDigitos(dia)}/${doisDigitos(mes)}/${ano}`;
}

/** `"09:49"`, ou `"09:49:57"` com `segundos`. Fuso da fábrica. */
export function formatarHora(instante: Date | string, segundos = false): string {
  const data = typeof instante === "string" ? new Date(instante) : instante;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    hour: "2-digit",
    minute: "2-digit",
    second: segundos ? "2-digit" : undefined,
    hourCycle: "h23",
  }).format(data);
}

/**
 * Número + palavra no singular ou no plural: `plural(1, "placa") → "1 placa"`,
 * `plural(1346, "placa") → "1.346 placas"`, `plural(0, "pacote") → "0 pacotes"`.
 * Plural irregular no terceiro argumento: `plural(2, "operador", "operadores")`.
 */
export function plural(quantidade: number, singular: string, noPlural = `${singular}s`): string {
  const palavra = Math.abs(quantidade) === 1 ? singular : noPlural;
  return `${formatarNumero(quantidade)} ${palavra}`;
}
