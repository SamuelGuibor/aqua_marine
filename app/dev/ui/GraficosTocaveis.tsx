"use client";

import { useState } from "react";

import { BarrasHorizontaisTocaveis } from "@/components/graficos/BarrasHorizontaisTocaveis";
import { LegendaBarrasPorDia, type DiaBarras } from "@/components/graficos/BarrasPorDia";
import { BarrasPorDiaTocavel } from "@/components/graficos/BarrasPorDiaTocavel";
import { LinhaTendencia } from "@/components/graficos/LinhaTendencia";
import { LegendaMatriz, MatrizDiaSetor, chaveCelula, type CelulaMatriz } from "@/components/graficos/MatrizDiaSetor";
import { formatarDuracao } from "@/lib/formatar";
import { COR_SETOR, fundoDaPausa } from "@/lib/graficos/cores";

// Demonstrações tocáveis da galeria de gráficos (SCRUM-28): o estado de seleção fica aqui.
// Dados de exemplo do protótipo (RH2-Desempenho, RH2-Pausas).

// Por dia: placas montadas + embaladas, 03/11 a 09/11. Meta do dia 540 (270 + 270), média 627.
const DIAS: DiaBarras[] = [
  { id: "0311", dia: "03/11", semana: "ter", valor: 801, variacao: null },
  { id: "0411", dia: "04/11", semana: "qua", valor: 695, variacao: -13 },
  { id: "0511", dia: "05/11", semana: "qui", valor: 565, variacao: -19 },
  { id: "0611", dia: "06/11", semana: "sex", valor: 415, variacao: -27 },
  { id: "0911", dia: "09/11", semana: "seg", valor: 660, variacao: 59 },
];

// Perdas por dia: 4,1% em 03/11 a 10,0% em 09/11, média do mês 5,34%.
const PERDAS = [
  { id: "0311", valor: 4.1, texto: "4,1%" },
  { id: "0411", valor: 5.0, texto: "5,0%" },
  { id: "0511", valor: 6.3, texto: "6,3%" },
  { id: "0611", valor: 8.8, texto: "8,8%" },
  { id: "0911", valor: 10.0, texto: "10,0%" },
];

export function DemoPorDia() {
  const [dia, setDia] = useState<string | null>(null);
  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <BarrasPorDiaTocavel
        rotulo="Produção por dia, placas montadas e embaladas"
        unidade="placas"
        dias={DIAS}
        linhas={[
          { tipo: "meta", valor: 540, texto: "meta 540" },
          { tipo: "media", valor: 627, texto: "média 627" },
        ]}
        selecionado={dia}
        aoSelecionar={setDia}
        leituraPadrao="4 de 5 dias na meta · média 627/dia"
      />
      <span className="text-14 font-bold text-texto-apoio">PERDAS</span>
      <LinhaTendencia
        rotulo="Perdas por dia subindo de 4,1% em 03/11 para 10,0% em 09/11; média do mês 5,34%"
        pontos={PERDAS}
        media={{ valor: 5.34, texto: "média 5,34%" }}
        selecionado={dia}
      />
      <LegendaBarrasPorDia />
    </div>
  );
}

const PAUSAS = [
  { id: "man", nome: "Manutenção", minutos: 43, paradas: 2, tom: "manutencao" as const },
  { id: "mat", nome: "Falta de material", minutos: 18, paradas: 1, tom: "material" as const },
  { id: "sem", nome: "Sem motivo", minutos: 13, paradas: 1, tom: "sem" as const },
  { id: "set", nome: "Troca de medida", minutos: 12, paradas: 1, tom: "troca" as const },
];

export function DemoPausas() {
  const [motivo, setMotivo] = useState<string | null>(null);
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <BarrasHorizontaisTocaveis
        rotulo="Tempo parado por motivo, hoje"
        arranjo="pausas"
        dicaToque="Tocar filtra o registro."
        selecionada={motivo}
        aoTocar={setMotivo}
        linhas={PAUSAS.map((p) => ({
          id: p.id,
          nome: p.nome,
          valor: p.minutos,
          texto: formatarDuracao(p.minutos),
          extra: p.paradas === 1 ? "1 parada" : `${p.paradas} paradas`,
          cor: fundoDaPausa(p.tom),
          marca: true,
        }))}
      />
      <p aria-live="polite" className="text-14 text-texto-apoio">
        {motivo ? `Filtro: ${PAUSAS.find((p) => p.id === motivo)?.nome}` : "Sem filtro · toque num motivo"}
      </p>
    </div>
  );
}

const SETORES_MATRIZ = [
  { id: "inj", nome: "Injetora", unidade: "placas boas", cor: COR_SETOR.inj },
  { id: "mon", nome: "Montagem", unidade: "montadas", cor: COR_SETOR.mon },
  { id: "tes", nome: "Teste & Embalagem", curto: "Teste & Emb.", unidade: "embaladas", cor: COR_SETOR.tes },
];

const DIAS_MATRIZ = [
  { id: "0311", dia: "03/11", semana: "ter", semanaLonga: "terça" },
  { id: "0411", dia: "04/11", semana: "qua", semanaLonga: "quarta" },
  { id: "0511", dia: "05/11", semana: "qui", semanaLonga: "quinta" },
  { id: "0611", dia: "06/11", semana: "sex", semanaLonga: "sexta" },
  { id: "0911", dia: "09/11", semana: "seg", semanaLonga: "segunda" },
];

// Só 4 registros têm número no protótipo; os outros ficam sem dados (célula tracejada).
const CELULAS: Record<string, CelulaMatriz> = {
  [chaveCelula("inj", "0911")]: { valor: 276, pctMeta: 102, origem: "tablet" },
  [chaveCelula("mon", "0911")]: { valor: 390, pctMeta: 144, origem: "tablet" },
  [chaveCelula("tes", "0911")]: { valor: 270, pctMeta: 100, origem: "tablet" },
  [chaveCelula("mon", "0611")]: { valor: 185, pctMeta: 69, origem: "rh" },
};

export function DemoMatriz() {
  const [tocada, setTocada] = useState<string | null>(null);
  const nome = (setor: string, dia: string) =>
    `${SETORES_MATRIZ.find((s) => s.id === setor)?.nome} · ${DIAS_MATRIZ.find((d) => d.id === dia)?.dia}`;
  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <LegendaMatriz />
      <MatrizDiaSetor
        rotulo="Registros por dia e setor"
        unidade="placas"
        setores={SETORES_MATRIZ}
        dias={DIAS_MATRIZ}
        celulas={CELULAS}
        selecionada={tocada}
        aoAbrir={(setor, dia) => setTocada(chaveCelula(setor, dia))}
      />
      <p aria-live="polite" className="text-14 text-texto-apoio">
        {tocada ? `Tocou: ${nome(...(tocada.split(":") as [string, string]))} (abrir o registro é do SCRUM-73)` : "Toque numa célula"}
      </p>
    </div>
  );
}
