import { cascaDoHistorico, type VistaHistoricoProps } from "@/components/historico/comum";
import { type CorrigirLote, LotesDoDia } from "@/components/historico/LotesDoDia";
import { type DiaDoHistoricoNaLista, HistoricoSetor } from "@/components/historico/HistoricoSetor";
import {
  type CartaoDoResumo,
  CartaoDetalhe,
  type ChipDoDia,
  GradeDetalhe,
  type Metrica,
  MeioDaLinha,
  type MeioDaLinhaProps,
  Metricas,
  NotaDetalhe,
} from "@/components/historico/pecas";
import type { DiaDoHistorico, HistoricoDoSetor } from "@/lib/dominio/historico";
import { rotuloMedida } from "@/lib/dominio/medidas";
import { formatarArea, formatarHora, formatarNumero, formatarPct, plural } from "@/lib/formatar";

import { dataCurta, formatarHm, horarioDoDia, semanaDoDia, textoDaMeta } from "./historico";

// Histórico do Teste & Embalagem (SCRUM-65), quadros Tela-HistTeste-*. Mesma casca, lilás do setor, mais a busca de
// dia (só em 30 dias e Este mês; filtra a lista no aparelho e não muda o resumo nem o arquivo). Com uma medida
// escolhida, embaladas, pacotes, defeitos e área só da medida; tempos, ritmo e meta do dia inteiro.

const numero = (n: number) => formatarNumero(n);
const hm = (min: number | null) => (min === null ? "—" : formatarHm(min));

export type VistaHistTesteProps = VistaHistoricoProps & {
  /** `?busca=` da página. */
  busca: string;
};

export function resumoDoTeste(h: HistoricoDoSetor, periodo: string): CartaoDoResumo[] {
  const r = h.resumo;
  const t = r.teste!;
  const emMedida = h.medida === null ? null : `${h.medida} m`;
  return [
    { rotulo: "Dias", valor: numero(r.dias), nota: periodo === "hoje" ? "dia em curso" : "com registro", tom: "neutro" },
    { rotulo: "Testadas", valor: numero(t.testadas), nota: "embaladas + defeitos", tom: "acao-claro" },
    { rotulo: "Embaladas", valor: numero(t.embaladas), nota: plural(t.pacotes, "pacote"), tom: "boa" },
    {
      rotulo: "Defeitos",
      valor: numero(t.defeitos),
      nota: t.pior ? `${formatarPct(t.perdaPct)} · pior ${dataCurta(t.pior.dia)}` : `${formatarPct(t.perdaPct)} de perda`,
      tom: "perda",
    },
    { rotulo: "Área", valor: formatarArea(r.areaM2), nota: emMedida ? `em ${emMedida}` : "todas as medidas", tom: "neutro" },
    {
      rotulo: "T. produtivo",
      valor: hm(r.produtivoMin),
      nota: emMedida ? "tempo é do dia todo" : `média ${r.mediaProdutivoMin === null ? "—" : formatarHm(r.mediaProdutivoMin)}/dia`,
      tom: "boa",
    },
    { rotulo: "T. parado", valor: hm(r.paradoMin), nota: emMedida ? "tempo é do dia todo" : "pausas registradas", tom: "atencao" },
  ];
}

export function linhaDoTeste(d: DiaDoHistorico, piorDoPeriodo: string | null): { meio: MeioDaLinhaProps; metricas: Metrica[] } {
  const f = d.teste!.filtrado;
  const chips: ChipDoDia[] = [
    ...d.teste!.porMedida
      .filter((p) => p.pacotes > 0)
      .map((p) => ({ texto: `${p.medida} m · ${plural(p.pacotes, "pacote")}`, tom: "medida-tes" as const })),
    ...d.origens.map((o) => ({ texto: o, tom: "origem" as const })),
  ];
  if (piorDoPeriodo === d.dia) chips.push({ texto: "maior perda do período", tom: "perda" });
  const meta = textoDaMeta(d, "embaladas");
  return {
    meio: {
      horario: horarioDoDia(d, formatarHm),
      titulo: `${numero(f.testadas)} testadas · ${plural(f.pacotes, "pacote")}`,
      meta: { ...meta, pctBarra: d.pctBarra, rotulo: `${numero(d.valorDoDia)} de ${numero(d.meta)} embaladas` },
      chips,
    },
    metricas: [
      { rotulo: "Embaladas", valor: numero(f.embaladas), tom: "boa" },
      { rotulo: "Defeitos", valor: numero(f.defeitos), tom: "perda" },
      { rotulo: "% perda", valor: formatarPct(f.perdaPct), tom: "perda" },
      { rotulo: "Ritmo", valor: d.ritmo === null ? "—" : `${d.ritmo}/h`, tom: "neutro" },
    ],
  };
}

const parte = (v: number, total: number) => (total > 0 ? Math.round((v / total) * 100) : 0);

/** Cartões do detalhe: um por medida com pacote, Defeitos e Tempo (dia inteiro). */
export function cartoesDoTeste(d: DiaDoHistorico) {
  const t = d.teste!.doDia;
  const fim = d.emAndamento ? "em andamento" : d.termino ? formatarHora(d.termino) : "—";
  return [
    ...d.teste!.porMedida
      .filter((p) => p.pacotes > 0)
      .map((p) => ({
        nome: rotuloMedida(p.medida),
        valor: numero(p.embaladas),
        tom: "setor" as const,
        linhas: [
          { rotulo: "Pacotes", valor: numero(p.pacotes) },
          { rotulo: "Área embalada", valor: formatarArea(p.areaM2) },
        ],
      })),
    {
      nome: "Defeitos",
      valor: numero(t.defeitos),
      tom: "perda" as const,
      linhas: [
        { rotulo: `Caninho · ${parte(t.caninho, t.defeitos)}%`, valor: numero(t.caninho) },
        { rotulo: `Cabeçote · ${parte(t.cabecote, t.defeitos)}%`, valor: numero(t.cabecote) },
      ],
    },
    {
      nome: "Tempo",
      valor: hm(d.produtivoMin),
      tom: "acao" as const,
      linhas: [
        { rotulo: "Início → fim", valor: `${d.inicio ? formatarHora(d.inicio) : "—"} → ${fim}` },
        { rotulo: "Parado", valor: hm(d.paradoMin) },
      ],
    },
  ];
}

export function diasDoTeste(h: HistoricoDoSetor, corrigir?: CorrigirLote): DiaDoHistoricoNaLista[] {
  const pior = h.resumo.teste?.pior?.dia ?? null;
  return h.dias.map((d) => {
    const { meio, metricas } = linhaDoTeste(d, pior);
    return {
      id: d.dia,
      data: dataCurta(d.dia),
      semana: semanaDoDia(d),
      busca: { dia: d.dia, semana: d.semana, ehHoje: d.ehHoje },
      meio: <MeioDaLinha {...meio} />,
      metricas: <Metricas itens={metricas} />,
      detalhe: (
        <>
          <GradeDetalhe>
            {cartoesDoTeste(d).map((c) => (
              <CartaoDetalhe key={c.nome} {...c} />
            ))}
          </GradeDetalhe>
          <LotesDoDia setor="tes" lotes={d.lotes} medidas={h.medidasDoCadastro} corrigir={corrigir} />
          <NotaDetalhe>Embaladas por medida, defeitos por tipo e tempo do dia. Toque de novo para fechar.</NotaDetalhe>
        </>
      ),
    };
  });
}

export function VistaHistTeste({
  periodo,
  medida,
  historico,
  estado,
  hoje,
  diaInicial,
  arquivoGerado,
  busca,
  corrigirLote,
}: VistaHistTesteProps) {
  const casca = cascaDoHistorico("tes", periodo, medida, historico, hoje, true);
  return (
    <HistoricoSetor
      {...casca}
      estado={historico ? estado : estado === "pronto" ? "erro" : estado}
      resumo={historico ? resumoDoTeste(historico, periodo) : []}
      dias={historico ? diasDoTeste(historico, corrigirLote) : []}
      diaInicial={diaInicial}
      arquivoGerado={arquivoGerado}
      busca={{ ativa: periodo === "30d" || periodo === "mes", inicial: busca }}
    />
  );
}
