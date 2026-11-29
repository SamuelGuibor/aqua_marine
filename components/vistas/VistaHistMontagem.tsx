import { cascaDoHistorico, type VistaHistoricoProps } from "@/components/historico/comum";
import { HistoricoSetor } from "@/components/historico/HistoricoSetor";
import type { DiaDaLista } from "@/components/historico/ListaDias";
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

import { dataCurta, horarioDoDia, semanaDoDia, textoDaMeta } from "./historico";

// Histórico da Montagem (SCRUM-64), quadros Tela-HistMontagem-*. Mesma casca da Injetora, verde-água do setor.
// Com uma medida escolhida, montadas, área e operadoras (e os cartões do detalhe) só da medida; a barra e o % da meta
// continuam contra a meta do dia inteiro (decisão do card).

const numero = (n: number) => formatarNumero(n);

export function resumoDaMontagem(h: HistoricoDoSetor): CartaoDoResumo[] {
  const r = h.resumo;
  const mon = r.montagem!;
  const destaque = mon.destaque;
  return [
    { rotulo: "Dias", valor: numero(r.dias), nota: "com registro", tom: "neutro" },
    { rotulo: "Montadas", valor: numero(r.valor), nota: h.medida === null ? "todas as mesas" : `em ${h.medida} m`, tom: "setor" },
    {
      rotulo: "Média/dia",
      valor: r.mediaPorDia === null ? "—" : numero(Math.round(r.mediaPorDia)),
      nota: `meta ${numero(r.meta)}`,
      tom: "neutro",
    },
    { rotulo: "Área", valor: formatarArea(r.areaM2), nota: "placas × m²", tom: "neutro" },
    { rotulo: "Ritmo", valor: mon.ritmo === null ? "—" : `${mon.ritmo}/h`, nota: "só dias com horário", tom: "boa" },
    {
      rotulo: "Destaque",
      valor: destaque?.nome ?? "—",
      nota: destaque ? `${plural(destaque.placas, "placa")} em ${dataCurta(destaque.dia)}` : "sem dados por operadora",
      tom: "setor",
    },
    {
      rotulo: "Para revisar",
      valor: numero(mon.paraRevisar),
      nota: mon.paraRevisar === 0 ? "nada pendente" : mon.paraRevisar === 1 ? "dia fechado com zero" : "dias fechados com zero",
      tom: mon.paraRevisar ? "perda" : "boa",
      tomNota: mon.paraRevisar ? "perda" : "boa",
    },
  ];
}

export function linhaDaMontagem(d: DiaDoHistorico): { meio: MeioDaLinhaProps; metricas: Metrica[] } {
  const f = d.montagem!.filtrado;
  const meta = d.fechadoComZero && d.valorDoDia === 0 ? { texto: "sem produção registrada", batida: false } : textoDaMeta(d);
  const chips: ChipDoDia[] = [
    ...d.medidas.map((m) => ({ texto: rotuloMedida(m), tom: "medida-mon" as const })),
    ...d.origens.map((o) => ({ texto: o, tom: "origem" as const })),
  ];
  if (d.semHorario && !d.fechadoComZero) chips.push({ texto: "sem horário", tom: "atencao" });
  if (d.paraRevisar) chips.push({ texto: "revisar fechamento", tom: "perda" });
  return {
    meio: {
      horario: horarioDoDia(d),
      titulo: `${plural(f.montadas, "placa montada", "placas montadas")}${f.operadoras ? ` · ${plural(f.operadoras, "operadora")}` : ""}`,
      meta: { ...meta, pctBarra: d.pctBarra, rotulo: `${numero(d.valorDoDia)} de ${numero(d.meta)} placas montadas` },
      chips,
    },
    metricas: [
      { rotulo: "Área", valor: formatarArea(f.areaM2), tom: "neutro" },
      { rotulo: "Ritmo", valor: d.ritmo === null ? "—" : `${d.ritmo}/h`, tom: "neutro" },
      { rotulo: "Meta", valor: formatarPct(d.pctMeta, 0), tom: (d.pctMeta ?? 0) >= 100 ? "boa" : "neutro" },
    ],
  };
}

/** A nota do detalhe do dia. */
export function notaDaMontagem(d: DiaDoHistorico): string {
  if (d.paraRevisar || (d.fechadoComZero && d.valorDoDia === 0)) {
    return `O dia foi fechado às ${d.fechadaEm ? formatarHora(d.fechadaEm) : "—"} sem nenhuma placa. Peça ao RH para revisar no Desempenho do RH.`;
  }
  if (d.montagem!.porOperadora.length) return "Por operadora e medida. Toque de novo para fechar.";
  if (d.origens.includes("Lançado pelo RH")) return "Lançado pelo RH sem divisão por operadora nem horário.";
  return "Sem divisão por operadora neste dia.";
}

export function diasDaMontagem(h: HistoricoDoSetor): DiaDaLista[] {
  return h.dias.map((d) => {
    const { meio, metricas } = linhaDaMontagem(d);
    const ops = d.montagem!.porOperadora;
    return {
      id: d.dia,
      data: dataCurta(d.dia),
      semana: semanaDoDia(d),
      alerta: d.paraRevisar,
      meio: <MeioDaLinha {...meio} />,
      metricas: <Metricas itens={metricas} />,
      detalhe: (
        <>
          {ops.length > 0 && (
            <GradeDetalhe>
              {ops.map((o) => (
                <CartaoDetalhe
                  key={o.nome}
                  nome={o.nome}
                  valor={numero(o.total)}
                  tom="setor"
                  linhas={o.linhas.map((l) => ({
                    rotulo: `${l.medida} m${l.mesa === null ? "" : ` · mesa ${l.mesa}`}`,
                    valor: numero(l.placas),
                  }))}
                />
              ))}
            </GradeDetalhe>
          )}
          <NotaDetalhe>{notaDaMontagem(d)}</NotaDetalhe>
        </>
      ),
    };
  });
}

export function VistaHistMontagem({ periodo, medida, historico, estado, hoje, diaInicial, arquivoGerado }: VistaHistoricoProps) {
  const casca = cascaDoHistorico("mon", periodo, medida, historico, hoje);
  return (
    <HistoricoSetor
      {...casca}
      estado={historico ? estado : estado === "pronto" ? "erro" : estado}
      resumo={historico ? resumoDaMontagem(historico) : []}
      dias={historico ? diasDaMontagem(historico) : []}
      diaInicial={diaInicial}
      arquivoGerado={arquivoGerado}
    />
  );
}
