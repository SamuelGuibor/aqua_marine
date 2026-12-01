import { cascaDoHistorico, type VistaHistoricoProps } from "@/components/historico/comum";
import { type CorrigirLote, LotesDoDia } from "@/components/historico/LotesDoDia";
import { DetalheInjetora, type MedidaDoDia, type QuadroDoDia } from "@/components/historico/DetalheInjetora";
import { HistoricoSetor } from "@/components/historico/HistoricoSetor";
import type { DiaDaLista } from "@/components/historico/ListaDias";
import {
  type CartaoDoResumo,
  type ChipDoDia,
  type Metrica,
  MeioDaLinha,
  type MeioDaLinhaProps,
  Metricas,
} from "@/components/historico/pecas";
import type { DiaDoHistorico, HistoricoDoSetor } from "@/lib/dominio/historico";
import { rotuloMedida } from "@/lib/dominio/medidas";
import { formatarArea, formatarDuracao, formatarHora, formatarNumero, formatarPct } from "@/lib/formatar";

import { dataCurta, horarioDoDia, semanaDoDia, textoDaMeta } from "./historico";

// Histórico da Injetora (SCRUM-63), quadros Tela-HistInjetora-*. Vista: recebe o histórico pronto e só formata.
// Com uma medida escolhida, produção (título, Perdidas, Eficiência, Área) só da medida; barra da meta, horário,
// Parado, etiquetas e os 8 quadros do detalhe continuam com o dia inteiro (decisão do card).

const numero = (n: number) => formatarNumero(n);
const tempo = (min: number | null) => (min === null ? "—" : formatarDuracao(min));

/** Os 7 cartões do resumo do período. */
export function resumoDaInjetora(h: HistoricoDoSetor): CartaoDoResumo[] {
  const r = h.resumo;
  const p = r.injetora!;
  const m = h.medida;
  const emMedida = m === null ? null : `${m} m`;
  return [
    { rotulo: "Dias", valor: numero(r.dias), nota: emMedida ? `dias com ${emMedida}` : "registros fechados", tom: "neutro" },
    {
      rotulo: "Placas boas",
      valor: numero(p.boas),
      nota: emMedida
        ? `em ${emMedida}`
        : `média ${r.mediaPorDia === null ? "—" : numero(Math.round(r.mediaPorDia))} · meta ${numero(r.meta)}`,
      tom: "boa",
    },
    { rotulo: "Perdidas", valor: numero(p.perdidas), nota: `eficiência ${formatarPct(p.eficiencia)}`, tom: "perda" },
    { rotulo: "Ciclos", valor: numero(p.ciclos), nota: emMedida ? "nesta medida" : "placa = 2 ciclos", tom: "acao" },
    { rotulo: "Área", valor: formatarArea(p.areaM2), nota: emMedida ? "nesta medida" : "placas boas × m²", tom: "neutro" },
    {
      rotulo: "T. produtivo",
      valor: tempo(r.produtivoMin),
      nota: emMedida ? "tempo é do dia todo" : `média ${r.mediaProdutivoMin === null ? "—" : formatarDuracao(r.mediaProdutivoMin)}/dia`,
      tom: "boa",
    },
    { rotulo: "T. parado", valor: tempo(r.paradoMin), nota: emMedida ? "tempo é do dia todo" : "pausas registradas", tom: "atencao" },
  ];
}

/** O meio e as métricas da linha do dia. */
export function linhaDaInjetora(d: DiaDoHistorico): { meio: MeioDaLinhaProps; metricas: Metrica[] } {
  const f = d.injetora!.filtrado;
  const meta = textoDaMeta(d);
  const chips: ChipDoDia[] = [
    ...d.medidas.map((m) => ({ texto: rotuloMedida(m), tom: "medida-inj" as const })),
    ...d.origens.map((o) => ({ texto: o, tom: "origem" as const })),
  ];
  return {
    meio: {
      horario: horarioDoDia(d),
      titulo: `${numero(f.boas)} placas boas · ${numero(f.ciclos)} ciclos`,
      meta: { ...meta, pctBarra: d.pctBarra, rotulo: `${numero(d.valorDoDia)} de ${numero(d.meta)} placas boas` },
      chips,
    },
    metricas: [
      { rotulo: "Perdidas", valor: numero(f.perdidas), tom: "perda" },
      { rotulo: "Eficiência", valor: formatarPct(f.eficiencia), tom: "neutro" },
      { rotulo: "Área", valor: formatarArea(f.areaM2), tom: "neutro" },
      { rotulo: "Parado", valor: tempo(d.paradoMin), tom: "atencao" },
    ],
  };
}

/** Os 8 quadros (dia inteiro) e os cartões por medida. */
export function detalheDaInjetora(d: DiaDoHistorico): { quadros: QuadroDoDia[]; porMedida: MedidaDoDia[] } {
  const t = d.injetora!.doDia;
  return {
    quadros: [
      { rotulo: "Placas boas", valor: numero(t.boas), tom: "boa" },
      { rotulo: "Perdidas", valor: numero(t.perdidas), tom: "perda" },
      { rotulo: "Ciclos totais", valor: numero(t.ciclos), tom: "texto" },
      { rotulo: "Área", valor: formatarArea(t.areaM2), tom: "texto" },
      { rotulo: "T. produtivo", valor: tempo(d.produtivoMin), tom: "acao" },
      { rotulo: "T. parado", valor: tempo(d.paradoMin), tom: "atencao" },
      { rotulo: "Início", valor: d.inicio ? formatarHora(d.inicio) : "—", tom: "texto" },
      { rotulo: "Término", valor: d.emAndamento ? "em andamento" : d.termino ? formatarHora(d.termino) : "—", tom: "texto" },
    ],
    porMedida: d.injetora!.porMedida.map((p) => ({
      medida: p.medida,
      nome: rotuloMedida(p.medida),
      linha: `${numero(p.perdidas)} perdidas · ${numero(p.ciclos)} ciclos · ${formatarArea(p.areaM2)}`,
      boas: numero(p.boas),
    })),
  };
}

export function diasDaInjetora(h: HistoricoDoSetor, corrigir?: CorrigirLote): DiaDaLista[] {
  return h.dias.map((d) => {
    const { meio, metricas } = linhaDaInjetora(d);
    return {
      id: d.dia,
      data: dataCurta(d.dia),
      semana: semanaDoDia(d),
      meio: <MeioDaLinha {...meio} />,
      metricas: <Metricas itens={metricas} />,
      detalhe: (
        <>
          <DetalheInjetora {...detalheDaInjetora(d)} />
          <LotesDoDia setor="inj" lotes={d.lotes} medidas={h.medidasDoCadastro} corrigir={corrigir} />
        </>
      ),
    };
  });
}

export function VistaHistInjetora({
  periodo,
  medida,
  historico,
  estado,
  hoje,
  diaInicial,
  arquivoGerado,
  corrigirLote,
}: VistaHistoricoProps) {
  const casca = cascaDoHistorico("inj", periodo, medida, historico, hoje);
  return (
    <HistoricoSetor
      {...casca}
      estado={historico ? estado : estado === "pronto" ? "erro" : estado}
      resumo={historico ? resumoDaInjetora(historico) : []}
      dias={historico ? diasDaInjetora(historico, corrigirLote) : []}
      diaInicial={diaInicial}
      arquivoGerado={arquivoGerado}
    />
  );
}
