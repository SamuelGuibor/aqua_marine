"use client";

import clsx from "clsx";
import Link from "next/link";
import { useId, useState } from "react";

import { EFEITO_TOQUE } from "@/components/base/estilos";
import { usePlacasPorPacote } from "@/hooks/usePlacasPorPacote";
import { type NovoItem, novoId } from "@/hooks/useSetorAoVivo";
import type { EstadoDoSetor } from "@/lib/consultas/setor";
import type { TipoRegistro } from "@/lib/dominio/producao";
import { MAX_PLACAS_POR_PACOTE, MIN_PLACAS_POR_PACOTE, PADRAO_PLACAS_POR_PACOTE } from "@/lib/dominio/teste";
import { formatarArea, formatarMedida, formatarNumero, plural } from "@/lib/formatar";

import { BotaoRegistro } from "./BotaoRegistro";
import {
  AzulejosDaTela,
  CartaoFabrica,
  CLASSE_FECHAR_DIA,
  CLASSE_FECHAR_LOTE,
  COR_DO_SETOR,
  HeroiDoDia,
  HeroiDoLote,
} from "./CartaoFabrica";
import { ConfirmacaoLote } from "./ConfirmacaoLote";
import { type FechamentoLocal, metrosDe, resumoDoPacote, telaTeste, textoDasOps, ultimoEvento } from "./contas";
import { FecharDia } from "./FecharDia";
import { SeletorTamanho } from "./SeletorTamanho";
import { TecladoRegistro } from "./TecladoRegistro";
import { UltimoRegistro } from "./UltimoRegistro";
import { useAgora } from "./useAgora";

// Miolo do Teste & Embalagem (SCRUM-56, 57, 59), quadros Tela-Teste-*: cartões "PACOTE ATUAL" e "RESUMO DO DIA"
// em cima e a faixa "Registrar" embaixo (posto); faixa em cima no tablet em pé; 1 coluna no celular.
// Na tela a corrida de um tamanho é o "pacote atual" (no banco, `lote`); o botão verde conta pacotes de N placas.
// Estoque do tamanho atual e OP abertas (SCRUM-59) vêm do estado do setor; o azulejo de OP só é link com
// sessão de RH/Admin (`somenteLeitura`), no tablet do operador é informação.

export type PainelTesteProps = {
  estado: EstadoDoSetor;
  enviar: (novo: NovoItem) => unknown;
  somenteLeitura?: boolean;
  aviso?: string | null;
  agoraFixo?: string;
  confirmacaoInicial?: number | null;
  /** Galeria: abre com a confirmação "Fechar o dia com zero?" (total zero). */
  confirmandoZeroInicial?: boolean;
  /** Galeria: placas por pacote deste aparelho, sem ler nem gravar o localStorage. */
  placasPorPacoteInicial?: number;
};

const ROTA_PEDIDOS = "/rh/pedidos";

export function PainelTeste({
  estado,
  enviar,
  somenteLeitura = false,
  aviso,
  agoraFixo,
  confirmacaoInicial = null,
  confirmandoZeroInicial,
  placasPorPacoteInicial,
}: PainelTesteProps) {
  const agora = useAgora(estado.atualizadoEm, agoraFixo);
  const [confirmacao, setConfirmacao] = useState<number | null>(confirmacaoInicial);
  const [semLote, setSemLote] = useState<number | null>(null);
  const [fechamento, setFechamento] = useState<FechamentoLocal | null>(null);
  const idPlacas = useId();

  const cfg = estado.config.placasPorPacote;
  const padrao = cfg.padrao ?? PADRAO_PLACAS_POR_PACOTE;
  const min = cfg.min ?? MIN_PLACAS_POR_PACOTE;
  const max = cfg.max ?? MAX_PLACAS_POR_PACOTE;
  const [ppp, definirPpp] = usePlacasPorPacote(padrao, min, max, placasPorPacoteInicial);

  const t = telaTeste(estado, agora, semLote);
  const m = t.medida;
  const metros = formatarMedida(m.metros, "curta");
  const lote = estado.lote;
  const evento = ultimoEvento(estado, "pacote", fechamento);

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
        // O −1 de pacote não manda placas: o servidor devolve as do último pacote (não 10 fixo).
        ...(tipo === "tes_pacote" && quantidade > 0 ? { placasNoPacote: ppp } : {}),
      },
    });
  }

  function desfazer(alvoId: string) {
    setConfirmacao(null);
    enviar({ tipo: "registro.desfazer", dados: { registroId: novoId(), alvoId } });
  }

  function escolherTamanho(medidaId: number) {
    // Trocar o tamanho não fecha o pacote: os próximos toques entram nele com a medida nova. Sem pacote aberto
    // (antes do primeiro toque do dia), o primeiro toque abre o pacote nesta medida.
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
  const n = (v: number) => <b>{formatarNumero(v)}</b>;
  const defeitosNoPacote = t.noPacote.caninho + t.noPacote.cabecote;

  const valorOps = textoDasOps(t.opsAbertas);
  const classeAzulejo =
    "flex h-[64px] min-w-0 flex-col justify-center gap-0.5 rounded-12 border border-fundo-trilho bg-azulejo px-3.5";

  return (
    <div className="flex flex-1 flex-col gap-3 tablet:gap-4">
      <div className="grid flex-none grid-cols-1 gap-3 tablet:flex-[1_0_auto] tablet:grid-cols-2 tablet:gap-4">
        <CartaoFabrica
          rotulo="Pacote atual"
          titulo="PACOTE ATUAL"
          setor="tes"
          acao={
            confirmacao === null && lote ? (
              <button
                type="button"
                onClick={() => setConfirmacao(m.id)}
                className={clsx(CLASSE_FECHAR_LOTE, EFEITO_TOQUE)}
              >
                Fechar pacote
              </button>
            ) : null
          }
        >
          <HeroiDoLote
            setor="tes"
            numero={t.pacote.embaladas}
            legenda="placas embaladas no pacote"
            tamanho={metros}
            porPlaca={`${formatarArea(m.area)} por placa`}
          />
          {confirmacao === null ? (
            <div className="flex min-h-0 flex-col gap-3.5 tablet:flex-1">
              <AzulejosDaTela itens={t.pacote.azulejos} tipo="lote" />
              <SeletorTamanho
                nome="pacote"
                dica="embalado hoje em cada tamanho"
                tamanhos={t.porMedida}
                atual={m.id}
                aoEscolher={escolherTamanho}
                corRotulo={COR_DO_SETOR.tes.titulo}
              />
            </div>
          ) : (
            <ConfirmacaoLote
              rotulo="Confirmar fechamento do pacote"
              titulo={
                troca ? `Fechar o pacote de ${metros} e começar ${novaMetros}?` : `Fechar o pacote de ${metros}?`
              }
              resumo={resumoDoPacote(t.pacote)}
              textoConfirmar={troca ? `Fechar e começar ${novaMetros}` : "Fechar pacote"}
              aoConfirmar={confirmar}
              aoCancelar={() => setConfirmacao(null)}
            />
          )}
        </CartaoFabrica>

        <CartaoFabrica
          rotulo="Resumo do dia"
          titulo="RESUMO DO DIA"
          setor="tes"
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
            setor="tes"
            meta={t.dia}
            legenda={`embaladas hoje · ${plural(t.dia.pacotes, "pacote")}`}
            rotuloBarra={`${t.dia.pct ?? 0}% da meta de embaladas do dia`}
          />
          <AzulejosDaTela itens={t.dia.azulejos} tipo="dia" />
        </CartaoFabrica>
      </div>

      <TecladoRegistro
        colunas="teste"
        principal={
          <BotaoRegistro
            porte="principal"
            tom="boa"
            titulo={`Pacote ${metros}`}
            legenda={
              <>
                finalizado · {plural(ppp, "placa")} · {n(t.noPacote.pacotes)} no pacote
              </>
            }
            podeMenos={t.noPacote.pacotes > 0}
            rotuloMenos="Tirar um pacote finalizado"
            {...tecla("tes_pacote")}
          />
        }
        secundarios={
          <div className="grid min-w-0 grid-rows-[auto_72px_72px] gap-2.5 tablet:grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex items-baseline justify-between gap-2 leading-[18px]">
              <span className="flex items-baseline gap-2">
                <span className="text-14 font-bold tracking-[0.1em] text-perda-claro">DEFEITO</span>
                <span className="text-14 text-texto-apoio">só quando reprovar</span>
              </span>
              <span className="text-14 text-texto-apoio">
                <b className="text-perda-claro">{formatarNumero(defeitosNoPacote)}</b> no pacote
              </span>
            </div>
            <BotaoRegistro
              porte="secundario"
              tom="perda"
              titulo="Caninho"
              legenda={<>teste de pressão · {n(t.noPacote.caninho)} no pacote</>}
              podeMenos={t.noPacote.caninho > 0}
              rotuloMenos="Tirar um defeito de caninho"
              {...tecla("tes_defeito_caninho")}
            />
            <BotaoRegistro
              porte="secundario"
              tom="perda"
              titulo="Cabeçote"
              legenda={<>teste de pressão · {n(t.noPacote.cabecote)} no pacote</>}
              podeMenos={t.noPacote.cabecote > 0}
              rotuloMenos="Tirar um defeito de cabeçote"
              {...tecla("tes_defeito_cabecote")}
            />
          </div>
        }
        apoio={
          <>
            <div
              role="group"
              aria-labelledby={idPlacas}
              className="flex min-w-0 flex-none flex-col gap-2 tablet:col-start-1 tablet:row-start-1"
            >
              <div className="flex items-baseline justify-between gap-2 leading-[18px]">
                <span id={idPlacas} className="text-14 font-bold tracking-[0.1em] text-setor-tes-claro">
                  PLACAS POR PACOTE
                </span>
                <span className={clsx("text-14 font-semibold", ppp === padrao ? "text-texto-apoio" : "text-atencao-claro")}>
                  {ppp === padrao ? `padrão ${padrao}` : `fora do padrão (${padrao})`}
                </span>
              </div>
              <div className="flex h-[60px] items-center gap-2 rounded-14 border border-fundo-trilho bg-azulejo px-1">
                <button
                  type="button"
                  onClick={() => definirPpp(ppp - 1)}
                  disabled={ppp <= min}
                  aria-label="Uma placa a menos por pacote"
                  className={clsx(
                    "h-[52px] w-16 flex-none rounded-12 border border-borda-controle bg-azulejo-botao p-0 font-cond text-24 font-extrabold text-texto",
                    EFEITO_TOQUE,
                  )}
                >
                  −1
                </button>
                <b aria-live="polite" className="min-w-0 flex-1 text-center font-cond text-40 font-extrabold leading-none">
                  {ppp}
                </b>
                <button
                  type="button"
                  onClick={() => definirPpp(ppp + 1)}
                  disabled={ppp >= max}
                  aria-label="Uma placa a mais por pacote"
                  className={clsx(
                    "h-[52px] w-16 flex-none rounded-12 border-2 border-setor-tes bg-setor-tes-fundo p-0 font-cond text-24 font-extrabold text-setor-tes-claro-2",
                    EFEITO_TOQUE,
                  )}
                >
                  +1
                </button>
              </div>
            </div>

            <div className="flex min-w-0 flex-none flex-col gap-2 tablet:col-start-1 tablet:row-start-2">
              <div className="flex items-baseline justify-between gap-2 leading-[18px]">
                <span className="text-14 font-bold tracking-[0.1em] text-setor-tes-claro">ESTOQUE E OP</span>
                <span className="hidden text-14 text-texto-apoio posto:inline">cada pacote entra no estoque</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className={classeAzulejo}>
                  <span className="truncate text-14 text-texto-apoio">Estoque {metros}</span>
                  <span className="truncate font-cond text-24 font-bold leading-[1.1]">
                    {t.estoque === null ? "—" : plural(t.estoque, "pacote")}
                  </span>
                </div>
                {somenteLeitura ? (
                  <Link href={ROTA_PEDIDOS} className={clsx(classeAzulejo, "text-texto no-underline", EFEITO_TOQUE)}>
                    <span className="truncate text-14 text-texto-apoio">Ordens de produção</span>
                    <span className="truncate text-18 font-bold leading-[1.2] text-acao-claro underline underline-offset-[3px]">
                      {valorOps}
                    </span>
                  </Link>
                ) : (
                  <div className={classeAzulejo}>
                    <span className="truncate text-14 text-texto-apoio">Ordens de produção</span>
                    <span className="truncate text-18 font-bold leading-[1.2]">{valorOps}</span>
                  </div>
                )}
              </div>
            </div>

            <UltimoRegistro
              setor="tes"
              evento={evento}
              aviso={aviso}
              aoDesfazer={desfazer}
              aoReabrir={somenteLeitura ? undefined : reabrir}
              className="tablet:col-start-2 tablet:row-span-2 tablet:row-start-1 posto:flex-1"
            />
          </>
        }
      />
    </div>
  );
}
