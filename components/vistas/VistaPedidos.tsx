"use client";

import { useCallback, useState } from "react";

import { Esqueleto, EstadoErro } from "@/components/base";
import type { AcoesPedidos } from "@/components/rh/pedidos/acoes";
import { EstoquePorMedida, NumerosDoTopo, PacotesPorDia } from "@/components/rh/pedidos/BlocosEstoque";
import { CabecalhoPedidos, opcoesDoFiltro } from "@/components/rh/pedidos/CabecalhoPedidos";
import {
  type AbaOP,
  chipDoUltimoDado,
  type DadosDaTela,
  type FiltroMedida,
  type IdNumeroPedidos,
  medidaDaOP,
  numerosDoTopo,
  opDoCodigo,
} from "@/components/rh/pedidos/contas";
import { FormularioOP, PainelAjuste, PainelMinimos } from "@/components/rh/pedidos/Formularios";
import { Movimentacoes } from "@/components/rh/pedidos/Movimentacoes";
import { OPAberta } from "@/components/rh/pedidos/OPAberta";
import { OrdensDeProducao } from "@/components/rh/pedidos/OrdensDeProducao";
import type { OPDoPedido } from "@/lib/consultas/pedidos";

// RH · Pedidos e estoque (SCRUM-74, 75, 76), quadros RH2-Pedidos-*. Vista: recebe os dados prontos, o filtro de
// medida e a OP aberta (a página liga os dois à URL; a galeria, a um estado local) e as ações de escrita.
// Ordem dos blocos: PC = Números (largura total) → esquerda Estoque e Pacotes por dia · direita OP e Movimentações
// (1fr / 2fr); tablet = Números → Estoque → OP → Pacotes por dia → Movimentações; celular = Estoque → Números → OP
// → Pacotes por dia → Movimentações. Uma marcação só: as colunas do PC viram `display: contents` abaixo de 1200 e
// a ordem sai de `order`.

const OK = async () => ({ ok: true as const });
const SEM_ACOES: AcoesPedidos = {
  criarOP: OK,
  editarOP: OK,
  cancelarOP: OK,
  registrarExpedicao: OK,
  ajustarEstoque: OK,
  definirMinimos: OK,
};

export type PainelPedidos = { tipo: "nova" } | { tipo: "editar"; op: OPDoPedido } | { tipo: "minimos" } | { tipo: "ajuste" } | null;

export type VistaPedidosProps = {
  /** `null` = ainda sem leitura (carregando, ou a primeira leitura falhou). */
  dados: DadosDaTela | null;
  falhou: boolean;
  filtro: FiltroMedida;
  aoMudarFiltro?: (f: FiltroMedida) => void;
  /** Código da OP aberta (`?op=OP-00015`). */
  op: string | null;
  aoAbrirOP?: (codigo: string) => void;
  aoFecharOP?: () => void;
  /** Escritas; sem elas (esqueleto do servidor) os botões só respondem "ok". */
  acoes?: AcoesPedidos;
  /** Depois de cada escrita que deu certo (a página consulta de novo na hora). */
  aoSalvar?: () => void;
  /** Galeria: estados que começam abertos. */
  folhaInicial?: boolean;
  dicaInicial?: IdNumeroPedidos | null;
  painelInicial?: "nova" | "editar" | "minimos" | "ajuste" | null;
  expedirInicial?: boolean;
  buscaInicial?: string;
  abaInicial?: AbaOP;
  todasInicial?: boolean;
};

function Carregando() {
  return (
    <div className="flex flex-col gap-[18px] tablet:gap-[22px]">
      <div className="grid grid-cols-2 gap-2.5 tablet:grid-cols-4 tablet:gap-3.5">
        {[0, 1, 2, 3].map((i) => (
          <Esqueleto key={i} forma="bloco" className="h-[124px]" rotulo="Carregando o número" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-[22px] pc:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Esqueleto forma="cartao" className="h-[380px]" rotulo="Carregando o estoque" />
        <Esqueleto forma="cartao" className="h-[380px]" rotulo="Carregando as ordens de produção" />
      </div>
    </div>
  );
}

export function VistaPedidos({
  dados,
  falhou,
  filtro,
  aoMudarFiltro,
  op,
  aoAbrirOP,
  aoFecharOP,
  acoes = SEM_ACOES,
  aoSalvar,
  folhaInicial = false,
  dicaInicial = null,
  painelInicial = null,
  expedirInicial = false,
  buscaInicial,
  abaInicial,
  todasInicial,
}: VistaPedidosProps) {
  const [folha, setFolha] = useState(folhaInicial);
  const [dica, setDica] = useState<IdNumeroPedidos | null>(dicaInicial);
  const opAberta = dados ? opDoCodigo(dados, op) : null;
  const [painel, setPainel] = useState<PainelPedidos>(() => {
    if (painelInicial === "editar") return opAberta ? { tipo: "editar", op: opAberta } : null;
    return painelInicial ? { tipo: painelInicial } : null;
  });
  const salvo = useCallback(() => aoSalvar?.(), [aoSalvar]);
  const abrirNova = useCallback(() => setPainel({ tipo: "nova" }), []);
  const abrirMinimos = useCallback(() => setPainel({ tipo: "minimos" }), []);
  const abrirAjuste = useCallback(() => setPainel({ tipo: "ajuste" }), []);
  const fecharPainel = () => setPainel(null);

  const cabecalho = (
    <CabecalhoPedidos
      chip={dados ? chipDoUltimoDado(dados) : null}
      opcoes={opcoesDoFiltro(dados?.medidas ?? [2, 3, 4, 5].map((m) => ({ comprimentoM: m })))}
      filtro={filtro}
      aoMudarFiltro={aoMudarFiltro}
      folhaAberta={folha}
      aoMudarFolha={setFolha}
      aoNovaOP={abrirNova}
      aoDefinirMinimos={abrirMinimos}
      aoAjustar={abrirAjuste}
    />
  );

  if (!dados) {
    return (
      <>
        {cabecalho}
        {falhou ? (
          <EstadoErro titulo="Não foi possível ler o estoque e os pedidos" texto="A tela tenta de novo sozinha a cada 30 segundos." />
        ) : (
          <Carregando />
        )}
      </>
    );
  }

  return (
    <>
      {cabecalho}
      {falhou && (
        <p role="status" className="rounded-10 border border-atencao-borda bg-atencao-fundo px-3.5 py-2.5 text-15 text-atencao-claro">
          Sem atualizar agora: a tela mostra a última leitura e tenta de novo sozinha.
        </p>
      )}
      <div className="flex flex-col gap-[18px] tablet:gap-[22px] pc:grid pc:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] pc:items-start">
        <NumerosDoTopo
          numeros={numerosDoTopo(dados, filtro)}
          dica={dica}
          aoMudarDica={setDica}
          className="order-2 tablet:order-1 pc:order-first pc:col-span-2"
        />
        <div className="contents pc:flex pc:min-w-0 pc:flex-col pc:gap-[22px]">
          <EstoquePorMedida dados={dados} filtro={filtro} aoMudarFiltro={aoMudarFiltro} className="order-1 tablet:order-2" />
          <PacotesPorDia dados={dados} className="order-4" />
        </div>
        <div className="contents pc:flex pc:min-w-0 pc:flex-col pc:gap-[22px]">
          <OrdensDeProducao
            dados={dados}
            filtro={filtro}
            aoAbrir={(o) => aoAbrirOP?.(o.codigo)}
            buscaInicial={buscaInicial}
            abaInicial={abaInicial}
            className="order-3"
          />
          <Movimentacoes dados={dados} filtro={filtro} todasInicial={todasInicial} className="order-5" />
        </div>
      </div>
      {/* Folga do botão flutuante "Nova OP" no celular (168 px no total com a da casca). */}
      <div aria-hidden="true" className="h-16 tablet:hidden" />

      <OPAberta
        op={opAberta}
        medida={opAberta ? medidaDaOP(dados, opAberta) : null}
        hoje={dados.dia}
        acoes={acoes}
        aoFechar={() => aoFecharOP?.()}
        aoEditar={(o) => setPainel({ tipo: "editar", op: o })}
        aoSalvar={salvo}
        expedirInicial={expedirInicial}
      />
      <FormularioOP
        aberta={painel?.tipo === "nova" || painel?.tipo === "editar"}
        op={painel?.tipo === "editar" ? painel.op : null}
        medidas={dados.medidas}
        medidaInicial={filtro}
        acoes={acoes}
        aoFechar={fecharPainel}
        aoSalvar={salvo}
      />
      <PainelMinimos aberto={painel?.tipo === "minimos"} medidas={dados.medidas} acoes={acoes} aoFechar={fecharPainel} aoSalvar={salvo} />
      <PainelAjuste
        aberto={painel?.tipo === "ajuste"}
        medidas={dados.medidas}
        medidaInicial={filtro}
        acoes={acoes}
        aoFechar={fecharPainel}
        aoSalvar={salvo}
      />
    </>
  );
}
