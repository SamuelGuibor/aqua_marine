"use client";

import clsx from "clsx";
import { useState } from "react";

import { Botao, Esqueleto, EstadoErro } from "@/components/base";
import { CabecalhoDesempenho } from "@/components/rh/desempenho/CabecalhoDesempenho";
import { Composicao, EficienciaTempo } from "@/components/rh/desempenho/Composicao";
import { PorDia, Registros } from "@/components/rh/desempenho/Dias";
import { type EstadoDoRegistro, PainelRegistro, type RespostaDoSalvar } from "@/components/rh/desempenho/Registro";
import type { FiltrosDesempenho } from "@/components/rh/desempenho/filtros";
import { numerosDoTopo, type IdNumeroDesempenho } from "@/components/rh/desempenho/textos";
import { MetasDoMesBloco, NumerosDoPeriodo } from "@/components/rh/desempenho/Topo";
import { abrirPainelRH } from "@/components/rh/NavegacaoRH";
import type { PedidoCorrecao } from "@/lib/dominio/correcoes-regras";
import {
  chaveDoRegistro,
  type Desempenho,
  lerChaveDoRegistro,
  nomeDoMes,
  type PeriodoDesempenho,
  temGrade,
  tituloDoDesempenho,
} from "@/lib/dominio/desempenho";
import type { SetorId } from "@/lib/dominio/tablets";

// RH · Desempenho (SCRUM-70 a 73), quadros RH2-Desempenho-*. Vista: recebe o resultado do período (SCRUM-69) e os
// filtros (a página liga à URL; a galeria, a um estado local). Os filtros só esmaecem: o resultado já vem quebrado.
// Ordem: cabeçalho · números · metas · [por dia | composição] · eficiência · registros; no celular as metas vêm antes
// dos números (por CSS `order`, sem marcação duplicada). A página do RH rola na vertical em todas as larguras.

export type VistaDesempenhoProps = {
  hoje: string;
  periodo: PeriodoDesempenho;
  estado: "pronto" | "carregando" | "erro";
  /** Resultado do período (só com Mês ou 7 dias). */
  dados: Desempenho | null;
  filtros: FiltrosDesempenho;
  aoMudar: (m: Partial<FiltrosDesempenho>) => void;
  aoTentarDeNovo?: () => void;
  /** Registro aberto (`inj-0911`, o `?registro=` da URL) e quem o abre (SCRUM-71/73). */
  registro?: string | null;
  aoAbrirRegistro?: (chave: string) => void;
  aoFecharRegistro?: () => void;
  /** O registro aberto, lido do servidor (SCRUM-73). */
  estadoRegistro?: EstadoDoRegistro | null;
  aoTentarRegistro?: () => void;
  aoSalvarCorrecao?: (pedido: PedidoCorrecao) => Promise<RespostaDoSalvar>;
  aoMarcarRevisado?: (setor: SetorId, dia: string) => Promise<RespostaDoSalvar>;
  /** Galeria: o formulário de correção (e o erro do motivo) começam abertos. */
  formularioInicial?: boolean;
  erroMotivoInicial?: boolean;
  /** Galeria: folha, caixa e dica começam abertas. */
  folhaInicial?: boolean;
  maisInicial?: boolean;
  dicaInicial?: IdNumeroDesempenho | null;
};

/** Ordem dos blocos: no celular metas (1) antes dos números (2) e o resto depois (3). */
export const ORDEM = { metas: "order-1 tablet:order-none", numeros: "order-2 tablet:order-none", resto: "order-3 tablet:order-none" };

function CaixaVazia({ titulo, texto, acao }: { titulo: string; texto?: string; acao: React.ReactNode }) {
  return (
    <section
      aria-label={titulo}
      data-estado-periodo=""
      className="order-3 flex flex-col items-center gap-3 rounded-16 border-2 border-dashed border-borda-forte px-6 py-10 text-center tablet:order-none tablet:py-14"
    >
      <p className="font-cond text-28 font-extrabold leading-none tablet:text-32">{titulo}</p>
      {texto && <p className="max-w-[46ch] text-16 text-texto-apoio">{texto}</p>}
      {acao}
    </section>
  );
}

function Carregando() {
  return (
    <>
      <div className={clsx("grid grid-cols-2 gap-2.5 tablet:grid-cols-4 tablet:gap-3.5", ORDEM.numeros)}>
        {[0, 1, 2, 3].map((i) => (
          <Esqueleto key={i} forma="bloco" className="h-[132px]" rotulo="Carregando o número" />
        ))}
      </div>
      <div className={clsx("flex flex-col gap-3", ORDEM.metas)}>
        <Esqueleto forma="titulo" className="w-44" rotulo="Carregando as metas" />
        <div className="flex flex-col gap-2.5 pc:grid pc:grid-cols-3 pc:gap-3.5">
          {[0, 1, 2].map((i) => (
            <Esqueleto key={i} forma="cartao" className="h-[190px]" rotulo="Carregando a meta" />
          ))}
        </div>
      </div>
      <div className={clsx("flex flex-col gap-[22px] pc:grid pc:grid-cols-[2fr_1fr]", ORDEM.resto)}>
        <Esqueleto forma="cartao" className="h-[440px]" rotulo="Carregando a produção por dia" />
        <Esqueleto forma="cartao" className="h-[440px]" rotulo="Carregando a composição" />
      </div>
      <Esqueleto forma="cartao" className={clsx("h-[300px]", ORDEM.resto)} rotulo="Carregando eficiência e tempo" />
      <Esqueleto forma="cartao" className={clsx("h-[320px]", ORDEM.resto)} rotulo="Carregando os registros" />
    </>
  );
}

/** O shell da página enquanto o período é lido: título, filtros e blocos em esqueleto. */
export function EsqueletoDesempenho() {
  return (
    <>
      <div className="flex flex-col gap-3">
        <Esqueleto forma="titulo" className="h-11 w-72" rotulo="Carregando o período" />
        <Esqueleto forma="linha" className="hidden h-11 w-[560px] max-w-full tablet:block" rotulo="Carregando os filtros" />
      </div>
      <Carregando />
    </>
  );
}

export function VistaDesempenho({
  hoje,
  periodo,
  estado,
  dados,
  filtros,
  aoMudar,
  aoTentarDeNovo,
  registro = null,
  aoAbrirRegistro,
  aoFecharRegistro,
  estadoRegistro = null,
  aoTentarRegistro,
  aoSalvarCorrecao,
  aoMarcarRevisado,
  formularioInicial,
  erroMotivoInicial,
  folhaInicial = false,
  maisInicial = false,
  dicaInicial = null,
}: VistaDesempenhoProps) {
  const [folha, setFolha] = useState(folhaInicial);
  const [mais, setMais] = useState(maisInicial);
  const [dica, setDica] = useState<IdNumeroDesempenho | null>(dicaInicial);
  const comGrade = temGrade(periodo);
  const d = comGrade && dados?.periodo === periodo ? dados : null;

  const cabecalho = (
    <CabecalhoDesempenho
      titulo={d?.titulo ?? tituloDoDesempenho(periodo, hoje)}
      selo={d && !d.semDados ? d.selo : null}
      filtros={filtros}
      aoMudar={aoMudar}
      medidas={d?.medidasAtivas ?? [2, 3, 4, 5]}
      operadoras={d?.operadoras ?? []}
      origens={d?.origens ?? []}
      folhaAberta={folha}
      aoMudarFolha={setFolha}
      maisAberto={mais}
      aoMudarMais={setMais}
    />
  );

  if (periodo === "hoje") {
    return (
      <>
        {cabecalho}
        <CaixaVazia
          titulo="Hoje fica em Agora"
          texto="O dia em andamento aparece na tela Agora; o Desempenho mostra os dias até ontem."
          acao={
            <Botao variante="primario" altura={48} href="/rh/agora" iconeDepois="seta-direita">
              Abrir Agora
            </Botao>
          }
        />
      </>
    );
  }
  if (!comGrade) {
    return (
      <>
        {cabecalho}
        <CaixaVazia
          titulo="Sem dados"
          texto="Este período ainda não está disponível."
          acao={
            <Botao variante="contorno" altura={48} onClick={() => aoMudar({ periodo: "mes" })}>
              Ver {nomeDoMes(hoje).toLowerCase()}
            </Botao>
          }
        />
      </>
    );
  }
  if (estado === "erro") {
    return (
      <>
        {cabecalho}
        <EstadoErro
          className="order-3 tablet:order-none"
          titulo="Não foi possível ler o desempenho do período"
          texto="Confira a conexão e tente de novo."
          aoTentar={aoTentarDeNovo}
        />
      </>
    );
  }
  if (estado === "carregando" || !d) {
    return (
      <>
        {cabecalho}
        <Carregando />
      </>
    );
  }
  const aberto = lerChaveDoRegistro(registro, d.dias, hoje);
  if (d.semDados) {
    return (
      <>
        {cabecalho}
        <CaixaVazia
          titulo="Sem dados"
          texto={`Nenhum dia com produção ${periodo === "mes" ? `em ${nomeDoMes(hoje).toLowerCase()}` : "nos últimos 7 dias"} até ontem.`}
          acao={null}
        />
      </>
    );
  }

  return (
    <>
      {cabecalho}
      <NumerosDoPeriodo className={ORDEM.numeros} numeros={numerosDoTopo(d, filtros.medida)} dica={dica} aoMudarDica={setDica} />
      <MetasDoMesBloco className={ORDEM.metas} metas={d.metas} setorFiltrado={filtros.setor} aoAbrirMetas={() => abrirPainelRH("metas")} />
      <div className={clsx("grid min-w-0 grid-cols-1 gap-[18px] tablet:gap-[22px] pc:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]", ORDEM.resto)}>
        <PorDia dados={d} dia={filtros.dia} aoMudarDia={(dia) => aoMudar({ dia })} />
        <Composicao
          dados={d}
          medida={filtros.medida}
          operadora={filtros.operadora}
          setor={filtros.setor}
          aba={filtros.aba}
          aoMudarAba={(aba) => aoMudar({ aba })}
        />
      </div>
      <EficienciaTempo className={ORDEM.resto} dados={d} />
      <Registros
        className={ORDEM.resto}
        dados={d}
        setor={filtros.setor}
        medida={filtros.medida}
        origem={filtros.origem}
        aberta={aberto ? `${aberto.setor}:${aberto.dia}` : null}
        aoAbrir={(s, dia) => aoAbrirRegistro?.(chaveDoRegistro(s, dia))}
      />
      <PainelRegistro
        aberto={aberto}
        dados={estadoRegistro}
        aoFechar={() => aoFecharRegistro?.()}
        aoTentarDeNovo={aoTentarRegistro}
        aoSalvar={aoSalvarCorrecao}
        aoMarcarRevisado={aberto && aoMarcarRevisado ? () => aoMarcarRevisado(aberto.setor, aberto.dia) : undefined}
        formularioInicial={formularioInicial}
        erroMotivoInicial={erroMotivoInicial}
      />
    </>
  );
}
