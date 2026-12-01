"use client";

import clsx from "clsx";
import { useState } from "react";

import { EFEITO_TOQUE } from "@/components/base/estilos";

import { type NovoItem, novoId } from "@/hooks/useSetorAoVivo";
import type { EstadoDoSetor } from "@/lib/consultas/setor";
import type { TipoRegistro } from "@/lib/dominio/producao";
import { formatarArea, formatarMedida, formatarNumero } from "@/lib/formatar";

import { BotaoRegistro } from "./BotaoRegistro";
import { AzulejosDaTela, CartaoFabrica, CLASSE_FECHAR_DIA, CLASSE_FECHAR_LOTE, COR_DO_SETOR, HeroiDoDia, HeroiDoLote } from "./CartaoFabrica";
import { ConfirmacaoLote } from "./ConfirmacaoLote";
import { type FechamentoLocal, metrosDe, resumoDoLote, telaInjetora, ultimoEvento } from "./contas";
import { FecharDia } from "./FecharDia";
import { SeletorTamanho } from "./SeletorTamanho";
import { TecladoRegistro } from "./TecladoRegistro";
import { UltimoRegistro } from "./UltimoRegistro";
import { useAgora } from "./useAgora";

// Miolo da Injetora (SCRUM-49, 50, 52), quadros Tela-Injetora-*: cartões "LOTE ATUAL" e "RESUMO DO DIA" em cima
// e o teclado "Registrar" embaixo (posto); teclado em cima no tablet em pé; 1 coluna no celular.
// Recebe o estado do setor (já com as operações otimistas) e a função que enfileira cada operação no sync:
// a página real liga ao `useSetorAoVivo`; a galeria aplica localmente. Em só leitura o <fieldset disabled>
// da casca desabilita os botões.

export type PainelInjetoraProps = {
  estado: EstadoDoSetor;
  enviar: (novo: NovoItem) => unknown;
  /** Sessão de RH/Admin (sem tablet do setor): só os números. */
  somenteLeitura?: boolean;
  /** Texto da recusa do servidor, na caixa "Último registro". */
  aviso?: string | null;
  /** Galeria: hora parada (ISO). */
  agoraFixo?: string;
  /** Galeria: abre com a confirmação de fechamento para esta medida. */
  confirmacaoInicial?: number | null;
  /** Galeria: abre com a confirmação "Fechar o dia com zero?" (total zero). */
  confirmandoZeroInicial?: boolean;
};

const PERDAS = [
  { tipo: "inj_perda_cab_meio", nome: "Cabeçote meio" },
  { tipo: "inj_perda_cab_total", nome: "Cabeçote total" },
  { tipo: "inj_perda_can_meio", nome: "Caninho meio" },
  { tipo: "inj_perda_can_total", nome: "Caninho total" },
] as const;

export function PainelInjetora({
  estado,
  enviar,
  somenteLeitura = false,
  aviso,
  agoraFixo,
  confirmacaoInicial = null,
  confirmandoZeroInicial,
}: PainelInjetoraProps) {
  const agora = useAgora(estado.atualizadoEm, agoraFixo);
  const [confirmacao, setConfirmacao] = useState<number | null>(confirmacaoInicial);
  const [semLote, setSemLote] = useState<number | null>(null);
  const [fechamento, setFechamento] = useState<FechamentoLocal | null>(null);

  const t = telaInjetora(estado, agora, semLote);
  const m = t.medida;
  const metros = formatarMedida(m.metros, "curta");
  const area = formatarArea(m.area);
  const lote = estado.lote;
  const evento = ultimoEvento(estado, "lote", fechamento);

  function registrar(tipo: TipoRegistro, quantidade: 1 | -1) {
    setConfirmacao(null);
    enviar({
      tipo: "registro",
      dados: {
        registroId: novoId(),
        tipoRegistro: tipo,
        quantidade,
        natureza: quantidade > 0 ? "toque" : "ajuste",
        ...(lote ? { loteId: lote.id } : {}),
        medidaId: m.id,
      },
    });
  }

  function desfazer(alvoId: string) {
    setConfirmacao(null);
    enviar({ tipo: "registro.desfazer", dados: { registroId: novoId(), alvoId } });
  }

  function escolherTamanho(medidaId: number) {
    // Trocar o tamanho não fecha o lote: os próximos toques entram nele com a medida nova. Sem lote aberto
    // (antes do primeiro toque do dia), o primeiro toque abre o lote nesta medida.
    setConfirmacao(null);
    setSemLote(medidaId);
    if (lote) enviar({ tipo: "lote.medida", dados: { loteId: lote.id, medidaId } });
  }

  function reabrir(r: { loteId: string; loteAtualId: string }) {
    setConfirmacao(null);
    setFechamento(null);
    enviar({ tipo: "lote.reabrir", dados: r });
  }

  function confirmar() {
    if (!lote || confirmacao === null) return;
    const novoLoteId = novoId();
    setFechamento({ novoLoteId, medidaAntigaId: lote.medidaId, loteAntigoId: lote.id });
    enviar({ tipo: "lote.fechar", dados: { loteId: lote.id, novoLoteId, novaMedidaId: confirmacao } });
    setConfirmacao(null);
  }

  const troca = confirmacao !== null && confirmacao !== m.id;
  const novaMetros = confirmacao !== null ? metrosDe(estado, confirmacao) : "";

  const tecla = (tipo: TipoRegistro) => ({
    aoMais: () => registrar(tipo, 1),
    aoMenos: () => registrar(tipo, -1),
  });
  const n = (tipo: keyof typeof t.noLote) => <b>{formatarNumero(t.noLote[tipo])}</b>;
  const perdasNoLote = PERDAS.reduce((s, p) => s + t.noLote[p.tipo], 0);

  return (
    <div className="flex flex-1 flex-col gap-3 tablet:gap-4">
      <div className="grid flex-none grid-cols-1 gap-3 tablet:flex-[1_0_auto] tablet:grid-cols-2 tablet:gap-4">
        <CartaoFabrica
          rotulo="Lote atual"
          titulo="LOTE ATUAL"
          setor="inj"
          acao={
            confirmacao === null && lote ? (
              <button
                type="button"
                onClick={() => setConfirmacao(m.id)}
                className={clsx(CLASSE_FECHAR_LOTE, EFEITO_TOQUE)}
              >
                Fechar lote
              </button>
            ) : null
          }
        >
          <HeroiDoLote
            setor="inj"
            numero={t.lote.boas}
            legenda="placas boas no lote"
            tamanho={metros}
            porPlaca={`${area} por placa`}
          />
          {confirmacao === null ? (
            <div className="flex min-h-0 flex-col gap-3.5 tablet:flex-1">
              <AzulejosDaTela itens={t.lote.azulejos} tipo="lote" />
              <SeletorTamanho
                nome="lote"
                dica="produzido hoje em cada tamanho"
                tamanhos={t.porMedida}
                atual={m.id}
                aoEscolher={escolherTamanho}
                corRotulo={COR_DO_SETOR.inj.titulo}
              />
            </div>
          ) : (
            <ConfirmacaoLote
              rotulo="Confirmar fechamento do lote"
              titulo={troca ? `Fechar o lote de ${metros} e começar ${novaMetros}?` : `Fechar o lote de ${metros}?`}
              resumo={resumoDoLote(t.lote)}
              textoConfirmar={troca ? `Fechar e começar ${novaMetros}` : "Fechar lote"}
              aoConfirmar={confirmar}
              aoCancelar={() => setConfirmacao(null)}
            />
          )}
        </CartaoFabrica>

        <CartaoFabrica
          rotulo="Resumo do dia"
          titulo="RESUMO DO DIA"
          setor="inj"
          acao={
            <FecharDia
              fechadoEm={estado.jornada?.fechadaEm ?? null}
              total={estado.totais.valor}
              disabled={somenteLeitura}
              aoFechar={(confirmouZero) => enviar({ tipo: "jornada.fechar", dados: { dia: estado.dia, confirmouZero } })}
              aoReabrir={() => enviar({ tipo: "jornada.reabrir", dados: { dia: estado.dia } })}
              className={CLASSE_FECHAR_DIA}
              confirmandoZeroInicial={confirmandoZeroInicial}
            />
          }
        >
          <HeroiDoDia
            setor="inj"
            meta={t.dia}
            legenda="placas boas hoje"
            rotuloBarra={`${t.dia.pct ?? 0}% da meta do dia`}
          />
          <AzulejosDaTela itens={t.dia.azulejos} tipo="dia" />
        </CartaoFabrica>
      </div>

      <TecladoRegistro
        colunas="injetora"
        principal={
          <BotaoRegistro
            porte="principal"
            tom="boa"
            titulo={`Placa boa ${metros}`}
            legenda={
              <>
                {area} · conta 2 ciclos · {n("inj_boa2")} no lote
              </>
            }
            podeMenos={t.noLote.inj_boa2 > 0}
            rotuloMenos="Tirar uma placa boa"
            {...tecla("inj_boa2")}
          />
        }
        secundarios={
          <div className="grid min-w-0 grid-rows-[72px_72px] gap-3 tablet:grid-rows-2">
            <BotaoRegistro
              porte="secundario"
              tom="boa-contorno"
              titulo="Placa"
              legenda={<>conta 1 ciclo · {n("inj_boa1")} no lote</>}
              podeMenos={t.noLote.inj_boa1 > 0}
              rotuloMenos="Tirar uma placa de 1 ciclo"
              {...tecla("inj_boa1")}
            />
            <BotaoRegistro
              porte="secundario"
              tom="vazio"
              titulo="Cabeça vazia"
              legenda={<>conta 1 ciclo · {n("inj_vazio")} no lote</>}
              podeMenos={t.noLote.inj_vazio > 0}
              rotuloMenos="Tirar uma cabeça vazia"
              {...tecla("inj_vazio")}
            />
          </div>
        }
        apoio={
          <>
            <div className="flex min-w-0 flex-none flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2 leading-[18px]">
                <span className="flex items-baseline gap-2">
                  <span className="text-14 font-bold tracking-[0.1em] text-perda-claro">PERDA</span>
                  <span className="text-14 text-texto-apoio">1 ciclo perdido cada</span>
                </span>
                <span className="text-14 text-texto-apoio">
                  <b className="text-perda-claro">{formatarNumero(perdasNoLote)}</b> no lote
                </span>
              </div>
              <div className="grid auto-rows-[56px] grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-3 gap-y-2 tablet:auto-rows-[64px] tablet:grid-cols-2">
                {PERDAS.map((p) => (
                  <BotaoRegistro
                    key={p.tipo}
                    porte="perda"
                    tom="perda"
                    titulo={p.nome}
                    legenda={<>{n(p.tipo)} no lote</>}
                    podeMenos={t.noLote[p.tipo] > 0}
                    rotuloMenos={`Tirar uma perda ${p.nome.toLowerCase()}`}
                    {...tecla(p.tipo)}
                  />
                ))}
              </div>
            </div>
            <UltimoRegistro
              setor="inj"
              evento={evento}
              aviso={aviso}
              aoDesfazer={desfazer}
              aoReabrir={somenteLeitura ? undefined : reabrir}
              className="posto:flex-1"
            />
          </>
        }
      />
    </div>
  );
}
