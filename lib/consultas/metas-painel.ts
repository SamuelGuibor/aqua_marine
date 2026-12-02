// Dados do painel Metas (SCRUM-51/80): meta vigente de cada setor, dias úteis do mês, soma da meta dos dias já
// passados (a meta da época), placas do mês até ontem, placas de hoje e a "Meta por tamanho". Sem cache próprio:
// o painel lê ao abrir (`GET /api/rh/metas`), então o valor salvo aparece na próxima abertura.
import { and, desc, eq, lte } from "drizzle-orm";

import { calendarioMes, medida, metaMedida, metaSetor } from "../db/schema";
import { anoMesEm, diasUteisDoMes } from "../dominio/calendario";
import { metaVigente } from "../dominio/metas";
import { diasUteisPassados } from "../dominio/metas-mes";
import type { SetorId } from "../dominio/tablets";
import { diaDe } from "../dominio/tempo";
import type { Leitor } from "./agora";
import { agoraDoRH } from "./agora-rh";
import { dbLeitura } from "../db/cliente";
import { lerDesempenho } from "./desempenho";

export type SetorDoPainel = {
  setorId: SetorId;
  metaDia: number;
  somaPassados: number;
  feitoAteOntem: number;
  hoje: number;
};

export type MedidaDoPainel = { id: number; rotulo: string; placasDia: number | null };

export type PainelMetas = {
  /** `AAAA-MM-DD` de hoje na fábrica. */
  dia: string;
  mes: string;
  diasUteis: number;
  decorridos: number;
  setores: SetorDoPainel[];
  medidas: MedidaDoPainel[];
};

const SETORES: readonly SetorId[] = ["inj", "mon", "tes"];
const NOMES_DO_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeDoMesDe = (dia: string) => NOMES_DO_MES[Number(dia.slice(5, 7)) - 1];

const num = (v: number) => Number(String(v).replace(".", ","));
/** "2 m · 1 m²" (o rótulo do protótipo). */
const rotuloDaMedida = (m: { comprimentoM: number; areaM2: number }) =>
  `${m.comprimentoM} m · ${num(m.areaM2).toLocaleString("pt-BR")} m²`;

export async function lerPainelMetas(agora: Date = new Date(), db: Leitor = dbLeitura()): Promise<PainelMetas> {
  const dia = diaDe(agora);
  const { ano, mes } = anoMesEm(agora);
  const [linhasMeta, calendario, medidas, vigentes, desempenho, hojeRH] = await Promise.all([
    db
      .select({ setorId: metaSetor.setorId, placasDia: metaSetor.placasDia, vigenteDe: metaSetor.vigenteDe })
      .from(metaSetor)
      .where(lte(metaSetor.vigenteDe, dia)),
    db
      .select({ diasUteis: calendarioMes.diasUteis })
      .from(calendarioMes)
      .where(and(eq(calendarioMes.ano, ano), eq(calendarioMes.mes, mes))),
    db.select({ id: medida.id, comprimentoM: medida.comprimentoM, areaM2: medida.areaM2 }).from(medida).where(eq(medida.ativa, true)).orderBy(medida.ordem),
    db
      .select({ medidaId: metaMedida.medidaId, placasDia: metaMedida.placasDia, vigenteDe: metaMedida.vigenteDe })
      .from(metaMedida)
      .where(lte(metaMedida.vigenteDe, dia))
      .orderBy(desc(metaMedida.vigenteDe)),
    lerDesempenho("mes", dia, { db }),
    agoraDoRH(agora, db),
  ]);
  const linhas = linhasMeta.map((l) => ({ setorId: l.setorId, placasDia: Number(l.placasDia), vigenteDe: String(l.vigenteDe) }));
  const passados = diasUteisPassados(ano, mes, dia);
  return {
    dia,
    mes: nomeDoMesDe(dia),
    diasUteis: calendario[0] ? Number(calendario[0].diasUteis) : diasUteisDoMes(ano, mes),
    decorridos: passados.length,
    setores: SETORES.map((s) => ({
      setorId: s,
      metaDia: metaVigente(linhas, s, dia),
      somaPassados: passados.reduce((t, d) => t + metaVigente(linhas, s, d), 0),
      feitoAteOntem: desempenho.metas.setores.find((x) => x.setorId === s)?.feito ?? 0,
      hoje: hojeRH.setores.find((x) => x.setorId === s)?.valor ?? 0,
    })),
    medidas: medidas.map((m) => ({
      id: Number(m.id),
      rotulo: rotuloDaMedida({ comprimentoM: Number(m.comprimentoM), areaM2: Number(m.areaM2) }),
      // `vigentes` vem do mais novo para o mais antigo: a primeira linha da medida é a vigente.
      placasDia: vigentes.find((v) => Number(v.medidaId) === Number(m.id))?.placasDia ?? null,
    })),
  };
}
