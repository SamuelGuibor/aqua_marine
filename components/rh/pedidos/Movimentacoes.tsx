"use client";

import clsx from "clsx";
import { useState } from "react";

import { Icone, type NomeIcone } from "@/components/base";
import { type ColunaTabela, TabelaCartoes } from "@/components/dados/TabelaCartoes";
import type { TipoMovimentacao } from "@/lib/consultas/pedidos";

import { CLASSE_BLOCO } from "./BlocosEstoque";
import { type DadosDaTela, type FiltroMedida, type LinhaMovimentacao, linhasDeMovimentacao, MOVIMENTACOES_VISIVEIS, TEXTO_DO_TIPO } from "./contas";

// Bloco "Movimentações" (SCRUM-76): legenda dos 4 tipos e a linha do tempo, a mais recente primeiro. Do tablet para
// cima, 6 colunas (ícone · quando · tipo · detalhe · medida · quantidade); no celular, cartão de 3 linhas sem o texto
// do tipo (fica o ícone). O filtro de medida esmaece as linhas que não incluem a medida. "Ver todas (N)" mostra os
// 30 dias; "Ver só as 5 últimas" volta.

export const TIPO: Record<TipoMovimentacao, { icone: NomeIcone; classe: string }> = {
  entrada: { icone: "pacote", classe: "bg-boa-fundo text-boa-claro" },
  reserva: { icone: "cadeado", classe: "bg-cartao-selecionado text-setor-tes" },
  expedicao: { icone: "sair", classe: "bg-azulejo-botao text-texto-2" },
  ajuste: { icone: "editar", classe: "bg-atencao-fundo text-atencao-claro" },
};

function IconeTipo({ tipo }: { tipo: TipoMovimentacao }) {
  return (
    <span className={clsx("inline-flex size-[38px] items-center justify-center rounded-full", TIPO[tipo].classe)}>
      <Icone nome={TIPO[tipo].icone} tamanho={18} rotulo={TEXTO_DO_TIPO[tipo]} />
    </span>
  );
}

const COLUNAS: readonly ColunaTabela<LinhaMovimentacao>[] = [
  { chave: "icone", titulo: "Tipo", largura: "38px", rotuloNoCartao: false, celula: (l) => <IconeTipo tipo={l.tipo} /> },
  { chave: "quando", titulo: "Quando", largura: "96px", rotuloNoCartao: false, celula: (l) => <span className="text-15 font-semibold text-texto-2">{l.quando}</span> },
  {
    chave: "tipo",
    titulo: "Movimento",
    largura: "92px",
    rotuloNoCartao: false,
    classeCelula: "hidden tablet:flex",
    celula: (l) => <span className={clsx("text-15 font-bold", l.tipo === "ajuste" ? "text-atencao-claro" : l.tipo === "entrada" ? "text-boa-claro" : "text-texto")}>{l.textoTipo}</span>,
  },
  {
    chave: "detalhe",
    titulo: "Detalhe",
    rotuloNoCartao: false,
    celula: (l) => <span className={clsx("text-15", l.tipo === "ajuste" ? "text-atencao-claro" : "text-texto-2")}>{l.detalhe}</span>,
  },
  {
    chave: "medida",
    titulo: "Medida",
    largura: "auto",
    rotuloNoCartao: false,
    celula: (l) =>
      l.medidas ? (
        <span className="inline-flex whitespace-nowrap rounded-full bg-azulejo-botao px-2.5 py-0.5 text-14 font-bold text-texto-2">{l.medidas}</span>
      ) : null,
  },
  {
    chave: "qtd",
    titulo: "Pacotes",
    largura: "56px",
    rotuloNoCartao: false,
    alinharCartao: "fim",
    alinharTabela: "fim",
    celula: (l) => (
      <b data-quantidade="" className={clsx("font-cond text-22 font-extrabold", l.positiva ? "text-boa-claro" : "text-texto-2")}>
        {l.quantidade}
      </b>
    ),
  },
];

export function Movimentacoes({
  dados,
  filtro,
  todasInicial = false,
  className,
}: {
  dados: Pick<DadosDaTela, "movimentacoes" | "medidas">;
  filtro: FiltroMedida;
  todasInicial?: boolean;
  className?: string;
}) {
  const [todas, setTodas] = useState(todasInicial);
  const linhas = linhasDeMovimentacao(dados, filtro);
  const visiveis = todas ? linhas : linhas.slice(0, MOVIMENTACOES_VISIVEIS);
  return (
    <section aria-labelledby="rh-pedidos-mov" data-bloco="mov" className={clsx(CLASSE_BLOCO, className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="rh-pedidos-mov" className="text-20 font-bold">
          Movimentações
        </h2>
        <span className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-14 text-texto-2">
          {(Object.keys(TIPO) as TipoMovimentacao[]).map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <span className={clsx("inline-flex size-6 items-center justify-center rounded-full", TIPO[t].classe)}>
                <Icone nome={TIPO[t].icone} tamanho={14} />
              </span>
              {TEXTO_DO_TIPO[t]}
            </span>
          ))}
        </span>
      </div>
      <TabelaCartoes
        rotulo="Movimentações do estoque"
        colunas={COLUNAS}
        linhas={visiveis}
        chaveDaLinha={(l) => l.id}
        cartao={{ colunas: "38px minmax(0,1fr) auto", areas: ["icone quando qtd", "icone detalhe qtd", "icone medida qtd"] }}
        classeDaLinha={(l) => clsx("!min-h-[56px] !py-2.5", l.esmaecida && "opacity-35")}
        vazio="Nenhuma movimentação nos últimos 30 dias."
        className="[&_ul]:gap-0"
      />
      {linhas.length > MOVIMENTACOES_VISIVEIS && (
        <button
          type="button"
          onClick={() => setTodas((v) => !v)}
          className="h-toque inline-flex items-center justify-center self-start rounded-10 border border-borda-controle px-3.5 text-15 font-semibold hover:bg-cartao-selecionado"
        >
          {todas ? `Ver só as ${MOVIMENTACOES_VISIVEIS} últimas` : `Ver todas (${linhas.length})`}
        </button>
      )}
    </section>
  );
}
