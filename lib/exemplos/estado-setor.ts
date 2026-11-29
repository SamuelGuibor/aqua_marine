// Montagem de um `EstadoDoSetor` de exemplo para a galeria das telas de operador (Injetora e Teste & Embalagem).
// Os totais saem das linhas por lote com as mesmas contas do tablet (lib/tablet/otimista), como o servidor somaria.
// Sem banco: só tipos de lib/consultas/setor.
import { catalogoDeExemplo } from "./pausas";
import type {
  ConfigDoSetor,
  EstadoDoSetor,
  LoteAnterior,
  RegistroRecente,
  TotalPorTipo,
  TotalPorTipoEMedida,
} from "../consultas/setor";
import type { SituacaoSetor } from "../consultas/agora";
import { TIPOS_QUE_CONTAM, type TipoRegistro } from "../dominio/producao";
import { contaOtimista } from "../tablet/otimista";

/** Dia dos quadros do protótipo (terça, 03/11). */
export const DIA_EXEMPLO = "2026-11-03";

/** `"15:36"` ou `"15:35:48"` de 03/11 no fuso da fábrica (UTC−3) → ISO. */
export function hora(hhmm: string): string {
  const [h, m, s = "00"] = hhmm.split(":");
  return new Date(`${DIA_EXEMPLO}T${h}:${m}:${s}.000-03:00`).toISOString();
}

/** As 4 medidas do seed (ids 1 a 4 = 2, 3, 4 e 5 m). */
export const MEDIDA = { m2: 1, m3: 2, m4: 3, m5: 4 } as const;

const MEDIDAS: ConfigDoSetor["medidas"] = [
  { id: MEDIDA.m2, comprimentoM: 2, areaM2: 1, ordem: 1 },
  { id: MEDIDA.m3, comprimentoM: 3, areaM2: 1.5, ordem: 2 },
  { id: MEDIDA.m4, comprimentoM: 4, areaM2: 2, ordem: 3 },
  { id: MEDIDA.m5, comprimentoM: 5, areaM2: 2.5, ordem: 4 },
];

/** Uma linha somada (tipo × quantidade); `placas` só para pacote fora de 10. */
export type LinhaExemplo = { tipo: TipoRegistro; quantidade: number; placas?: number };

export type LoteExemplo = { id: string; medidaId: number; sequencia: number; abertoEm: string; linhas: LinhaExemplo[] };

export type EstadoExemplo = {
  setorId: "inj" | "tes";
  agora: string;
  meta?: number;
  situacao: SituacaoSetor;
  /** Lote aberto (com as linhas dele). */
  lote: LoteExemplo | null;
  /** Lotes já fechados hoje (só as linhas e a medida entram nos totais do dia). */
  fechados?: { medidaId: number; linhas: LinhaExemplo[] }[];
  loteAnterior?: LoteAnterior | null;
  primeiroEm: string | null;
  ultimos?: RegistroRecente[];
  fechadaEm?: string | null;
  estoque?: EstadoDoSetor["estoque"];
  /** Pausa aberta ou parada sem motivo (galeria das pausas, SCRUM-60 e 61). */
  parada?: EstadoDoSetor["parada"];
  /** Minutos parados no dia (Tempo parado). */
  paradoMin?: number;
};

/** UUID fixo de exemplo (`n` em hexadecimal no fim). */
export function idExemplo(n: number): string {
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
}

function totalDaLinha(l: LinhaExemplo): TotalPorTipo {
  const conta = contaOtimista(l.tipo, l.quantidade, 10);
  return { tipo: l.tipo, quantidade: l.quantidade, placas: l.placas ?? conta.placas, ciclos: conta.ciclos };
}

function somarPorTipo(linhas: readonly TotalPorTipo[]): TotalPorTipo[] {
  const m = new Map<TipoRegistro, TotalPorTipo>();
  for (const l of linhas) {
    const t = m.get(l.tipo) ?? { tipo: l.tipo, quantidade: 0, placas: 0, ciclos: 0 };
    t.quantidade += l.quantidade;
    t.placas += l.placas;
    t.ciclos += l.ciclos;
    m.set(l.tipo, t);
  }
  return [...m.values()];
}

export function estadoDeExemplo(e: EstadoExemplo): EstadoDoSetor {
  const lotes = [...(e.fechados ?? []), ...(e.lote ? [{ medidaId: e.lote.medidaId, linhas: e.lote.linhas }] : [])];
  const porTipoEMedida: TotalPorTipoEMedida[] = [];
  for (const l of lotes) {
    for (const t of somarPorTipo(l.linhas.map(totalDaLinha))) {
      const atual = porTipoEMedida.find((x) => x.tipo === t.tipo && x.medidaId === l.medidaId);
      if (atual) {
        atual.quantidade += t.quantidade;
        atual.placas += t.placas;
        atual.ciclos += t.ciclos;
      } else {
        porTipoEMedida.push({ ...t, medidaId: l.medidaId });
      }
    }
  }
  const porTipo = somarPorTipo(porTipoEMedida);
  const contam = TIPOS_QUE_CONTAM[e.setorId];
  const valor = porTipo.filter((t) => contam.includes(t.tipo)).reduce((s, t) => s + t.placas, 0);
  const ultimos = e.ultimos ?? [];

  return {
    setorId: e.setorId,
    nome: e.setorId === "inj" ? "Injetora" : "Teste & Embalagem",
    dia: DIA_EXEMPLO,
    versao: `${DIA_EXEMPLO}:1`,
    atualizadoEm: e.agora,
    situacao: e.situacao,
    parada: e.parada ?? null,
    atividade: {
      ultimoRegistroEm: ultimos[0]?.ocorridoEm ?? e.primeiroEm,
      ultimaAtividadeEm: ultimos[0]?.ocorridoEm ?? e.primeiroEm,
      minutosLimite: e.setorId === "inj" ? 10 : 15,
    },
    tempos: e.primeiroEm ? { refeicaoMin: 0, paradoMin: e.paradoMin ?? 0, ativoMin: 0 } : null,
    config: {
      setorId: e.setorId,
      meta: e.meta ?? 270,
      minutosAvisoParada: e.setorId === "inj" ? 10 : 15,
      placasPorPacote: e.setorId === "tes" ? { padrao: 10, min: 1, max: 30 } : { padrao: null, min: null, max: null },
      inicioJornada: null,
      fechamentoAutomatico: null,
      medidas: MEDIDAS,
      pausas: catalogoDeExemplo(e.setorId),
    },
    jornada: e.primeiroEm
      ? {
          id: idExemplo(900),
          abertaEm: e.primeiroEm,
          fechadaEm: e.fechadaEm ?? null,
          fechamento: e.fechadaEm ? "manual" : null,
          fechadaComZero: false,
          semHorario: false,
        }
      : null,
    lote: e.lote && {
      id: e.lote.id,
      dia: DIA_EXEMPLO,
      medidaId: e.lote.medidaId,
      sequencia: e.lote.sequencia,
      abertoEm: e.lote.abertoEm,
      totais: somarPorTipo(e.lote.linhas.map(totalDaLinha)),
    },
    lotesHoje: lotes.length,
    loteAnterior: e.loteAnterior ?? null,
    totais: {
      valor,
      porTipo,
      porTipoEMedida,
      primeiroEm: e.primeiroEm,
      ultimoEm: ultimos[0]?.ocorridoEm ?? e.primeiroEm,
    },
    ultimosRegistros: ultimos,
    mesas: null,
    operadoras: null,
    producaoMontagem: null,
    estoque: e.estoque ?? null,
  };
}

/** Um registro recente (os campos que a tela usa). */
export function registro(
  n: number,
  r: Pick<RegistroRecente, "tipo" | "medidaId" | "loteId" | "ocorridoEm"> &
    Partial<Pick<RegistroRecente, "natureza" | "quantidade" | "placas" | "estornaId">>,
): RegistroRecente {
  const quantidade = r.quantidade ?? 1;
  const conta = contaOtimista(r.tipo, quantidade, 10);
  return {
    id: idExemplo(n),
    tipo: r.tipo,
    natureza: r.natureza ?? (quantidade > 0 ? "toque" : "ajuste"),
    quantidade,
    placas: r.placas ?? conta.placas,
    ciclos: conta.ciclos,
    medidaId: r.medidaId,
    loteId: r.loteId,
    mesaId: null,
    operadoraId: null,
    origem: "tablet",
    estornaId: r.estornaId ?? null,
    ocorridoEm: r.ocorridoEm,
  };
}
