// Painéis da seção "Setores" da tela RH · Agora (SCRUM-68): Injetora (placas, ladrilhos), Montagem (operadoras,
// mesas) e Teste & Embalagem (resultado), já com o filtro de medida. Puras, como `contas.ts`.
import type { AgoraRH } from "@/lib/consultas/agora-rh";
import { ciclosPerdidos, perdas } from "@/lib/dominio/injetora";
import { temposDoDia } from "@/lib/dominio/pausas";
import type { SetorId } from "@/lib/dominio/tablets";
import { perdaTeste, testadas as contaTestadas } from "@/lib/dominio/teste";
import { formatarMedida, formatarNumero, formatarPct } from "@/lib/formatar";

import { contagemInjetora, type FiltroMedida, idsDoFiltro, type NumerosDoSetor, numerosDoSetor, passa, q } from "./contas";

const ORDEM: readonly SetorId[] = ["inj", "mon", "tes"];

// ---------------------------------------------------------------------------

export type ParteBarra = { rotulo: string; valor: number; texto: string };
export type Ladrilho = { rotulo: string; valor: string; tom: "neutro" | "perda" | "boa" };

export type PainelInjetora = {
  vazio: string | null;
  /** "lote 3 m · 1,5 m²"; `null` sem lote aberto ou sem produção. */
  etiqueta: string | null;
  placas: ParteBarra[];
  ladrilhos: Ladrilho[];
};

export type LinhaOperadora = {
  id: string;
  nome: string;
  total: number;
  /** 0 a 100, contra a maior. */
  largura: number;
  semMesa: boolean;
  /** "Mesa 1 · 2 m · 1 m² · 44 / Mesa 2 · 3 m · 1,5 m² · 21". */
  detalhe: string;
};

export type CartaoMesa = {
  id: string;
  rotulo: string;
  /** Mesa com operadora atual. */
  ocupada: boolean;
  quantidade: number;
  operadora: string | null;
  /** "2 m" da medida atual; `null` sem medida. */
  medida: string | null;
  /** Ocupada com outra medida que a filtrada. */
  esmaecida: boolean;
};

export type PainelMontagem = {
  vazio: string | null;
  /** Hora do último registro (ISO); `null` sem produção. */
  ultimoEm: string | null;
  operadoras: LinhaOperadora[];
  mesas: CartaoMesa[];
  ladrilhos: Ladrilho[];
};

export type PainelTeste = {
  vazio: string | null;
  ultimoEm: string | null;
  testadas: number;
  resultado: ParteBarra[];
  ladrilhos: Ladrilho[];
};

export type PaineisDoAgora = { inj: PainelInjetora; mon: PainelMontagem; tes: PainelTeste };

const parte = (rotulo: string, valor: number): ParteBarra => ({ rotulo, valor, texto: formatarNumero(valor) });
const area = (m2: number) => `${formatarNumero(m2, 1)} m²`;

export function paineisDoAgora(dados: AgoraRH, filtro: FiltroMedida): PaineisDoAgora {
  const det = dados.detalhe;
  const ids = idsDoFiltro(det, filtro);
  const semDia = ORDEM.every((s) => det.linhas[s].length === 0);
  const vazioDe = (n: NumerosDoSetor, temAlgo: boolean) =>
    temAlgo ? null : semDia || n.semProducao || filtro === null ? "Sem produção hoje" : `Sem ${formatarMedida(filtro, "curta")} hoje`;
  const metrosDe = (id: number | null) => det.medidas.find((m) => m.id === id);
  const resumo = (s: SetorId) => dados.setores.find((x) => x.setorId === s);

  // Injetora
  const inj = numerosDoSetor("inj", dados, ids);
  const c = contagemInjetora(inj.soma);
  const vaziosInj = q(inj.soma, "inj_vazio");
  const perdasInj = perdas(c);
  const ciclosInj = Object.values(inj.soma).reduce((n, t) => n + (t?.ciclos ?? 0), 0);
  const lote = metrosDe(det.lotes.inj);
  const vazioInj = vazioDe(inj, inj.valor + perdasInj + vaziosInj > 0);

  // Montagem
  const mon = numerosDoSetor("mon", dados, ids);
  const linhasMon = det.montagem.filter((l) => passa(ids, l.medidaId));
  const porOperadora = new Map<string, { nome: string; total: number; partes: string[] }>();
  for (const l of linhasMon) {
    if (!l.operadoraId) continue;
    const o = porOperadora.get(l.operadoraId) ?? { nome: l.operadoraNome ?? "Operadora", total: 0, partes: [] };
    o.total += l.placas;
    const mesa = det.mesas.find((m) => m.id === l.mesaId);
    const m = metrosDe(l.medidaId);
    o.partes.push(
      `${mesa ? `Mesa ${mesa.numero}` : "sem mesa"} · ${m ? formatarMedida(m.comprimentoM, "longa") : "—"} · ${formatarNumero(l.placas)}`,
    );
    porOperadora.set(l.operadoraId, o);
  }
  const ordenadas = [...porOperadora.entries()]
    .filter(([, o]) => o.total > 0)
    .toSorted((a, b) => b[1].total - a[1].total || a[1].nome.localeCompare(b[1].nome, "pt-BR"));
  const maior = ordenadas[0]?.[1].total ?? 1;
  const operadoras: LinhaOperadora[] = ordenadas.map(([id, o]) => ({
    id,
    nome: o.nome,
    total: o.total,
    largura: (o.total / maior) * 100,
    semMesa: !det.mesas.some((m) => m.operadoraId === id),
    detalhe: o.partes.join(" / "),
  }));
  const mesas: CartaoMesa[] = det.mesas.map((m) => {
    const ocupada = m.operadoraId !== null;
    const medidaAtual = metrosDe(m.medidaId);
    return {
      id: m.id,
      rotulo: `Mesa ${m.numero}`,
      ocupada,
      quantidade: det.montagem.filter((l) => l.mesaId === m.id).reduce((n, l) => n + l.placas, 0),
      operadora: m.operadoraNome,
      medida: medidaAtual ? formatarMedida(medidaAtual.comprimentoM, "curta") : null,
      esmaecida: ocupada && ids !== null && !passa(ids, m.medidaId),
    };
  });

  // Teste & Embalagem
  const tes = numerosDoSetor("tes", dados, ids);
  const caninho = q(tes.soma, "tes_defeito_caninho");
  const cabecote = q(tes.soma, "tes_defeito_cabecote");
  const reprovadas = caninho + cabecote;
  const testadas = contaTestadas(tes.valor, reprovadas);
  const vazioTes = vazioDe(tes, testadas > 0);

  return {
    inj: {
      vazio: vazioInj,
      etiqueta: vazioInj || !lote ? null : `lote ${formatarMedida(lote.comprimentoM, "longa")}`,
      placas: [parte("boas", inj.valor), parte("perdas", perdasInj), parte("vazios", vaziosInj)],
      ladrilhos: [
        { rotulo: "Ciclos", valor: formatarNumero(ciclosInj), tom: "neutro" },
        { rotulo: "Ciclos perdidos", valor: formatarNumero(ciclosPerdidos(c)), tom: "perda" },
        { rotulo: "Área", valor: area(inj.area), tom: "neutro" },
      ],
    },
    mon: {
      vazio: vazioDe(mon, mon.valor !== 0 || operadoras.length > 0),
      ultimoEm: resumo("mon")?.ultimoEm ?? null,
      operadoras,
      mesas,
      ladrilhos: [
        { rotulo: "Área", valor: area(mon.area), tom: "neutro" },
        { rotulo: "Operadoras", valor: formatarNumero(operadoras.length), tom: "neutro" },
      ],
    },
    tes: {
      vazio: vazioTes,
      ultimoEm: resumo("tes")?.ultimoEm ?? null,
      testadas,
      resultado: [parte("embaladas", tes.valor), parte("caninho", caninho), parte("cabeçote", cabecote)],
      ladrilhos: [
        { rotulo: "Reprovadas", valor: formatarNumero(reprovadas), tom: "perda" },
        { rotulo: "Perda", valor: formatarPct(perdaTeste(tes.valor, reprovadas)), tom: "perda" },
        { rotulo: "Embaladas", valor: formatarNumero(tes.valor), tom: "boa" },
        { rotulo: "Pacotes", valor: formatarNumero(q(tes.soma, "tes_pacote")), tom: "neutro" },
      ],
    },
  };
}

/**
 * TEMPO da Injetora: ativa × parada (pausas não planejadas) do primeiro registro do dia até agora (ou até o
 * fechamento), pela `temposDoDia` de SCRUM-47. Corre no aparelho com a hora do servidor estimada. Não reage ao
 * filtro (como no protótipo). `null` sem registro hoje.
 */
export function tempoDaInjetora(dados: AgoraRH, agoraMs: number): { ativoMin: number; paradoMin: number } | null {
  const primeiro = dados.setores.find((s) => s.setorId === "inj")?.primeiroEm;
  if (!primeiro) return null;
  const fim = dados.detalhe.fechadaEm.inj ? new Date(dados.detalhe.fechadaEm.inj) : new Date(agoraMs);
  const pausas = dados.detalhe.pausasInjetora.map((p) => ({
    inicio: new Date(p.inicio),
    fim: p.fim ? new Date(p.fim) : null,
    planejada: p.planejada,
  }));
  const { ativoMin, paradoMin } = temposDoDia(new Date(primeiro), fim, pausas);
  return { ativoMin, paradoMin };
}
