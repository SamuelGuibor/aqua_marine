"use client";

import clsx from "clsx";
import Link from "next/link";

import { Botao } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import type { CabecalhoOperadorProps } from "@/components/casca/CabecalhoOperador";
import { MioloOperador } from "@/components/casca/CascaOperador";
import { ProvedorModoSetor } from "@/components/casca/ModoSetor";
import { SetorComPausa } from "@/components/pausa/SetorComPausa";
import type { NovoItem } from "@/hooks/useSetorAoVivo";
import { estiloDoSetor } from "@/components/casca/cores";
import { FecharDia } from "@/components/fabrica/FecharDia";
import { AnelMeta } from "@/components/graficos/AnelMeta";
import { BarraProgresso } from "@/components/graficos/BarraProgresso";
import type { EstadoDoSetor } from "@/lib/consultas/setor";
import { formatarArea, formatarHora, formatarMedida, formatarNumero } from "@/lib/formatar";
import { cores } from "@/lib/tema/tokens";

import { type MesaDaRaia, type RaiaDaOperadora, raiasDaMontagem, resumoDoDia, textoDaPilula, textoDeMesas } from "./montagem";

// Montagem (SCRUM-54), quadros Tela-Montagem-*: painel "Hoje" com o anel da meta e uma raia por operadora com
// mesa ativa, da maior para a menor no dia, com −1 / +1 em cada mesa. Vista pura: o miolo recebe o estado do setor
// e as ações (a página liga ao sync; a galeria, a um estado local). A casca do operador (barra do setor) vem de
// fora na página real (`TelaDoSetor`); `VistaMontagem` a monta com valores fixos para a galeria.
//
// Arranjo: a partir de 1280, Hoje em coluna de 340 px ao lado das raias, e as raias esticam até o pé (até 3 raias
// cabem em 1280×800 sem rolar). Abaixo de 1280, Hoje vira faixa em cima. A raia tem 3 zonas a partir de 1024
// (iPad deitado, decisão do card) e 2 linhas abaixo disso; no celular as mesas da raia empilham.

export type MioloMontagemProps = {
  estado: EstadoDoSetor;
  /** Sessão de RH/Admin: +1, −1 e Fechar dia desabilitados (o `<fieldset>` da casca também desabilita). */
  somenteLeitura?: boolean;
  /** Hora de agora (ISO) para o ritmo e a previsão; sem ela, a hora da leitura. */
  agora?: string;
  /** +1 (`toque`) ou −1 (`ajuste`) na mesa. */
  aoTocar: (mesa: MesaDaRaia, delta: 1 | -1) => void;
  aoFecharDia: (confirmouZero: boolean) => void;
  /** "Reabrir" do dia fechado por engano. */
  aoReabrirDia?: () => void;
  /** Recusa do servidor, já em texto. */
  rejeicao?: string | null;
  /** Galeria: abre com a confirmação "Fechar o dia com zero?" (total zero). */
  confirmandoZeroInicial?: boolean;
};

export type VistaMontagemProps = MioloMontagemProps &
  Pick<CabecalhoOperadorProps, "situacao" | "textoSituacao" | "dataFixa" | "horaFixa"> & {
    /** Pausar, Retomar e o aviso de parada (galeria: estado local). */
    enviarPausa?: (novo: NovoItem) => unknown;
    /** Galeria: abre com o aviso de pausa manual. */
    pausaManualInicial?: boolean;
  };

/** O que a galeria guarda por estado (as ações a galeria monta). */
export type ExemploMontagem = Omit<VistaMontagemProps, "aoTocar" | "aoFecharDia" | "rejeicao" | "agora" | "enviarPausa">;

export const HREF_MESAS = "/fabrica/montagem/mesas";

/** A tela inteira com a barra do setor (galeria). A hora fica parada na do estado de exemplo. */
export function VistaMontagem({
  textoSituacao,
  dataFixa,
  horaFixa,
  enviarPausa = semAcao,
  pausaManualInicial,
  ...miolo
}: VistaMontagemProps) {
  const leitura = Boolean(miolo.somenteLeitura);
  return (
    <div className="casca-cabe casca-operador bg-fundo text-texto" style={estiloDoSetor("mon")}>
      <ProvedorModoSetor valor={{ setor: "mon", somenteLeitura: leitura }}>
        <SetorComPausa
          estado={miolo.estado}
          enviar={enviarPausa}
          agoraFixo={miolo.estado.atualizadoEm}
          manualInicial={pausaManualInicial}
          barra={{
            setor: "mon",
            textoSituacao,
            somenteLeitura: leitura,
            hrefHistorico: "/fabrica/montagem/historico",
            dataFixa,
            horaFixa,
          }}
        >
          <MioloOperador somenteLeitura={leitura}>
            <MioloMontagem {...miolo} />
          </MioloOperador>
        </SetorComPausa>
      </ProvedorModoSetor>
    </div>
  );
}

const semAcao = () => {};

/** O miolo: painel Hoje e as raias. Vai dentro do `MioloOperador`. */
export function MioloMontagem({
  estado,
  somenteLeitura,
  agora,
  aoTocar,
  aoFecharDia,
  aoReabrirDia,
  rejeicao,
  confirmandoZeroInicial,
}: MioloMontagemProps) {
  const resumo = resumoDoDia(estado, agora);
  const raias = raiasDaMontagem(estado, agora);
  const pilula = textoDaPilula(estado.mesas ?? []);

  return (
    <div className="miolo-montagem flex min-h-0 min-w-0 flex-1 flex-col gap-3 tablet:gap-4 posto:flex-row">
      <PainelHoje
        estado={estado}
        resumo={resumo}
        somenteLeitura={somenteLeitura}
        aoFecharDia={aoFecharDia}
        aoReabrirDia={aoReabrirDia}
        confirmandoZeroInicial={confirmandoZeroInicial}
      />

      <section aria-label="Operadoras" className="raias-montagem flex min-w-0 flex-1 flex-col gap-3">
        {raias.length > 0 ? (
          raias.map((raia) => (
            <Raia key={raia.operadoraId} raia={raia} somenteLeitura={somenteLeitura} aoTocar={aoTocar} />
          ))
        ) : (
          <div className="flex min-h-[200px] flex-1 flex-col items-center justify-center gap-4 rounded-22 border border-dashed border-setor-mon-borda-tracejada p-6 text-center">
            <p className="text-20 font-semibold text-texto-2">Nenhuma mesa configurada</p>
            <Botao href={HREF_MESAS} variante="secundario" altura={48}>
              Painel de mesas e operadoras
            </Botao>
          </div>
        )}

        {rejeicao && (
          <p role="alert" className="text-15 font-semibold text-perda-claro">
            {rejeicao}
          </p>
        )}

        {(raias.length > 0 || pilula) && (
          <div className="flex flex-none flex-wrap items-center justify-between gap-2.5">
            {raias.length > 0 && (
              <Botao href={HREF_MESAS} variante="secundario" altura={48} className="w-full tablet:w-auto">
                Painel de mesas e operadoras
              </Botao>
            )}
            {pilula && (
              <Link
                href={HREF_MESAS}
                className={clsx(
                  "inline-flex min-h-[48px] w-full items-center justify-center rounded-full border border-atencao-borda bg-atencao-fundo px-4 py-1.5 text-center text-15 font-semibold leading-snug text-atencao-claro-2 tablet:min-h-[44px] tablet:w-auto",
                  EFEITO_TOQUE,
                )}
              >
                {pilula}
              </Link>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function PainelHoje({
  estado,
  resumo,
  somenteLeitura,
  aoFecharDia,
  aoReabrirDia,
  confirmandoZeroInicial,
}: {
  estado: EstadoDoSetor;
  resumo: ReturnType<typeof resumoDoDia>;
  somenteLeitura?: boolean;
  aoFecharDia: (confirmouZero: boolean) => void;
  aoReabrirDia?: () => void;
  confirmandoZeroInicial?: boolean;
}) {
  const { total, meta, pct } = resumo;
  const stats = [
    { rotulo: "Ritmo", valor: `${formatarNumero(resumo.ritmo ?? 0)}/h` },
    { rotulo: "Bate a meta", valor: resumo.bateMeta },
    { rotulo: "Último pulso", valor: resumo.ultimoPulso ? formatarHora(resumo.ultimoPulso, true) : "—" },
    { rotulo: "Área total", valor: formatarArea(resumo.areaM2) },
  ];

  return (
    <section
      aria-label="Hoje"
      className={clsx(
        "grid flex-none justify-items-center gap-3 rounded-22 border border-setor-mon-borda bg-setor-mon-painel p-4",
        "[grid-template-areas:'cap'_'ring'_'falta'_'stats'_'fd'] [grid-template-columns:minmax(0,1fr)]",
        "tablet:items-center tablet:justify-items-stretch tablet:gap-x-5 tablet:gap-y-3 tablet:p-5",
        "tablet:[grid-template-areas:'cap_fd'_'ring_falta'_'ring_stats'] tablet:[grid-template-columns:auto_minmax(0,1fr)]",
        "posto:flex posto:w-[340px] posto:flex-col posto:items-center posto:gap-4",
      )}
    >
      <span className="justify-self-start text-15 font-bold tracking-[.1em] text-setor-mon-claro-2 [grid-area:cap] posto:self-start">
        PLACAS MONTADAS HOJE
      </span>
      <AnelMeta
        pct={pct}
        rotulo={`${pct ?? 0}% da meta de ${formatarNumero(meta)} placas`}
        cor={cores.setor.mon.DEFAULT}
        trilho={cores.setor.mon.fundo}
        espessura={0.077}
        className="size-[180px] [grid-area:ring] posto:size-[236px]"
        centro={
          <>
            <span className="font-cond text-64 font-extrabold leading-none text-texto posto:text-88">
              {formatarNumero(total)}
            </span>
            <span className="text-17 font-semibold text-setor-mon-claro-3">
              de {formatarNumero(meta)} · {pct ?? 0}%
            </span>
          </>
        }
      />
      <span aria-live="polite" className="text-center text-22 font-bold text-texto-branco [grid-area:falta] tablet:self-end tablet:text-left posto:self-auto posto:text-center">
        {resumo.faltam === null ? "Meta batida" : `Faltam ${formatarNumero(resumo.faltam)} para a meta`}
      </span>
      <dl className="grid w-full grid-cols-2 gap-2 self-stretch [grid-area:stats] tablet:self-start posto:self-stretch">
        {stats.map((s) => (
          <div
            key={s.rotulo}
            className="flex min-h-[64px] flex-col justify-center gap-0.5 rounded-12 border border-setor-mon-azulejo-borda bg-setor-mon-azulejo px-3.5 py-2"
          >
            <dt className="text-14 text-setor-mon-claro-2">{s.rotulo}</dt>
            <dd className="font-cond text-24 font-bold leading-tight tabular-nums">{s.valor}</dd>
          </div>
        ))}
      </dl>
      <FecharDia
        fechadoEm={estado.jornada?.fechadaEm ?? null}
        total={total}
        aoFechar={aoFecharDia}
        aoReabrir={aoReabrirDia}
        disabled={somenteLeitura}
        tom="mon"
        confirmandoZeroInicial={confirmandoZeroInicial}
        className="!min-h-[48px] w-full [grid-area:fd] tablet:w-auto tablet:justify-self-end posto:mt-auto posto:w-full posto:!basis-auto posto:self-stretch"
      />
    </section>
  );
}

function Raia({
  raia,
  somenteLeitura,
  aoTocar,
}: {
  raia: RaiaDaOperadora;
  somenteLeitura?: boolean;
  aoTocar: (mesa: MesaDaRaia, delta: 1 | -1) => void;
}) {
  const { nome } = raia;
  return (
    <article
      aria-label={nome}
      className={clsx(
        "raia-montagem grid items-center gap-3 rounded-22 border border-borda bg-cartao p-3.5 tablet:px-4",
        "[grid-template-areas:'who_tot'_'mesas_mesas'] [grid-template-columns:minmax(0,1fr)_auto]",
        "largo:gap-[18px] largo:px-5 largo:[grid-template-areas:'who_mesas_tot'] largo:[grid-template-columns:190px_minmax(0,1fr)_168px]",
        // flex-[1_0_auto]: as raias esticam até o pé, mas nunca ficam menores que o conteúdo (uma operadora em
        // 3 mesas quebra os cartões em 2 linhas; com flex-1 a raia encolhia e a mesa 3 invadia a raia de baixo).
        "posto:min-h-[150px] posto:flex-[1_0_auto]",
      )}
    >
      <div className="flex min-w-0 items-center gap-3.5 [grid-area:who]">
        <span
          aria-hidden="true"
          className="inline-flex size-12 flex-none items-center justify-center rounded-full border-2 border-setor-mon bg-setor-mon-fundo font-cond text-24 font-extrabold leading-none text-setor-mon-claro-3 tablet:size-14 tablet:text-28"
        >
          {nome.trim().charAt(0).toLocaleUpperCase("pt-BR")}
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-22 font-bold leading-tight tablet:text-26">{nome}</h2>
          <p className="text-15 text-texto-apoio">{textoDeMesas(raia.mesas.map((m) => m.numero))}</p>
        </div>
      </div>

      <div className="grid min-w-0 gap-2.5 [grid-area:mesas] tablet:[grid-template-columns:repeat(auto-fit,minmax(196px,1fr))]">
        {raia.mesas.map((m) => (
          <CartaoMesa key={m.id} mesa={m} nome={nome} somenteLeitura={somenteLeitura} aoTocar={aoTocar} />
        ))}
      </div>

      <div
        className={clsx(
          "flex min-w-0 flex-col items-end gap-1 [grid-area:tot]",
          "tablet:grid tablet:items-center tablet:gap-x-3 tablet:gap-y-1.5 tablet:[grid-template-areas:'n_s'_'n_bar'] tablet:[grid-template-columns:auto_auto]",
          "largo:flex largo:flex-col largo:items-end largo:gap-1.5",
        )}
      >
        <span className="font-cond text-48 font-extrabold leading-none text-setor-mon-claro [grid-area:n] tablet:text-52 largo:text-64">
          {formatarNumero(raia.total)}
        </span>
        <span className="whitespace-nowrap text-15 text-texto-apoio [grid-area:s]">
          {raia.pctDoDia}% do dia · {formatarNumero(raia.ritmo ?? 0)}/h
        </span>
        <BarraProgresso
          pct={raia.pctDoDia}
          cor="bg-setor-mon"
          altura={8}
          rotulo={`${raia.pctDoDia}% das placas de hoje`}
          className="w-[120px] [grid-area:bar] tablet:w-[150px] largo:w-full"
        />
        <Link
          href={HREF_MESAS}
          className="hidden min-h-[44px] items-center px-1 text-15 font-semibold text-acao-claro underline underline-offset-[3px] largo:inline-flex"
        >
          Corrigir quantidade
        </Link>
      </div>
    </article>
  );
}

const PASSO = clsx(
  "inline-flex h-14 w-[60px] flex-none items-center justify-center rounded-14 font-cond text-24 font-extrabold leading-none",
  EFEITO_TOQUE,
);

function CartaoMesa({
  mesa,
  nome,
  somenteLeitura,
  aoTocar,
}: {
  mesa: MesaDaRaia;
  nome: string;
  somenteLeitura?: boolean;
  aoTocar: (mesa: MesaDaRaia, delta: 1 | -1) => void;
}) {
  const pulso = mesa.ultimoEm ? formatarHora(mesa.ultimoEm) : "—";
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-16 border border-fundo-trilho bg-fundo p-3">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <b className="whitespace-nowrap text-18 font-bold leading-tight">Mesa {mesa.numero}</b>
        {mesa.metros !== null && (
          <span className="whitespace-nowrap rounded-8 bg-setor-mon-fundo px-2.5 py-[3px] text-15 font-bold leading-tight text-setor-mon-claro-3">
            {formatarMedida(mesa.metros, "curta")}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Tirar uma placa da mesa ${mesa.numero}, de ${nome}`}
          disabled={somenteLeitura || mesa.quantidade <= 0}
          onClick={() => aoTocar(mesa, -1)}
          className={clsx(PASSO, "border border-borda-controle bg-azulejo-botao text-texto")}
        >
          −1
        </button>
        <output
          aria-live="polite"
          aria-label={`Mesa ${mesa.numero}: ${mesa.quantidade} placas`}
          className="min-w-0 flex-1 text-center font-cond text-46 font-extrabold leading-none tabular-nums"
        >
          {formatarNumero(mesa.quantidade)}
        </output>
        <button
          type="button"
          aria-label={`Somar uma placa na mesa ${mesa.numero}, de ${nome}`}
          disabled={somenteLeitura}
          onClick={() => aoTocar(mesa, 1)}
          className={clsx(PASSO, "border-2 border-setor-mon bg-setor-mon-painel text-setor-mon-claro-3")}
        >
          +1
        </button>
      </div>
      <span className="truncate text-center text-14 leading-tight text-texto-apoio">
        pulso {pulso}
        {mesa.temBotao && " · botão"}
      </span>
    </div>
  );
}
