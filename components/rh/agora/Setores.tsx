"use client";

import clsx from "clsx";
import { type ReactNode, useSyncExternalStore } from "react";

import { Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { BarraDividida } from "@/components/graficos/BarraDividida";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import type { SetorId } from "@/lib/dominio/tablets";
import { formatarDuracao, formatarHora, formatarNumero } from "@/lib/formatar";
import { cores } from "@/lib/tema/tokens";

import { IconeRH } from "../IconeRH";
import { abrirPainelRH } from "../NavegacaoRH";
import type { Etapa } from "./contas";
import { ResumoEtapa } from "./Etapas";
import type { Ladrilho, PaineisDoAgora, ParteBarra } from "./paineis";
import { COR_SETOR, EstadoSetor } from "./pecas";

// Seção "Setores" da tela Agora (SCRUM-68): um painel por setor e o setor em foco (`?setor=`) por largura:
// - PC: os 3 lado a lado; o do foco ganha borda azul, os outros esmaecem (.45) e aparece "Ver todos".
// - Tablet: seletor de 3 segmentos e um painel por vez (sem foco, Injetora).
// - Celular: a seção não aparece; o foco abre o setor em tela cheia (`Sobreposicao`, "‹ Agora"), com o resumo
//   grande da etapa e o painel. O voltar do aparelho fecha (o foco entra no histórico, ver AgoraAoVivo).

const NOME: Record<SetorId, string> = { inj: "Injetora", mon: "Montagem", tes: "Teste & Embalagem" };
const NOME_FALADO: Record<SetorId, string> = { inj: "Injetora", mon: "Montagem", tes: "Teste e Embalagem" };
const ORDEM: readonly SetorId[] = ["inj", "mon", "tes"];

const CELULAR = "(max-width: 767px)";

/** Largura de celular (< 768), ao vivo. No servidor, `false` (a tela cheia só abre no aparelho). */
export function useEhCelular(): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const consulta = window.matchMedia(CELULAR);
      consulta.addEventListener("change", avisar);
      return () => consulta.removeEventListener("change", avisar);
    },
    () => window.matchMedia(CELULAR).matches,
    () => false,
  );
}

// ---------------------------------------------------------------------------
// Peças dos painéis
// ---------------------------------------------------------------------------

function Bloco({ titulo, lado, children }: { titulo: string; lado?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="flex flex-wrap items-baseline justify-between gap-x-2.5 gap-y-1">
        <span className="text-14 font-bold tracking-[.08em] text-texto-apoio">{titulo}</span>
        {lado && <span className="text-14 text-texto-apoio">{lado}</span>}
      </span>
      {children}
    </div>
  );
}

const TOM_LADRILHO = { neutro: "text-texto", perda: "text-perda-claro", boa: "text-boa-claro" } as const;

function Ladrilhos({ itens, colunas }: { itens: readonly Ladrilho[]; colunas: 2 | 3 }) {
  return (
    <div className={clsx("grid gap-2", colunas === 3 ? "grid-cols-3" : "grid-cols-2")}>
      {itens.map((l) => (
        <div key={l.rotulo} className="flex min-w-0 flex-col gap-1 rounded-12 border border-fundo-trilho bg-fundo px-3 py-2.5">
          <span className="truncate text-14 text-texto-apoio">{l.rotulo}</span>
          <b className={clsx("whitespace-nowrap font-cond text-24 font-extrabold leading-none", TOM_LADRILHO[l.tom])}>{l.valor}</b>
        </div>
      ))}
    </div>
  );
}

function Barra({ partes, cores: corDe, rotulo }: { partes: readonly ParteBarra[]; cores: readonly string[]; rotulo: string }) {
  return (
    <BarraDividida
      altura={16}
      rotulo={rotulo}
      partes={partes.map((p, i) => ({ valor: p.valor, cor: corDe[i], rotulo: p.rotulo, texto: p.texto }))}
    />
  );
}

function Vazio({ texto }: { texto: string }) {
  return (
    <div className="flex min-h-[170px] flex-col items-center justify-center gap-2.5 rounded-12 border border-dashed border-borda-controle p-5 text-center text-16 font-semibold text-texto-apoio">
      <IconeRH nome="bandeja" tamanho={32} className="text-texto-icone-fraco" />
      <span>{texto}</span>
    </div>
  );
}

function Etiqueta({ children, relogio }: { children: ReactNode; relogio?: boolean }) {
  return (
    <span className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap text-14 text-texto-apoio">
      {relogio && <IconeRH nome="relogio" tamanho={16} />}
      {children}
    </span>
  );
}

export type DadosDoPainel = {
  paineis: PaineisDoAgora;
  etapas: readonly Etapa[];
  /** TEMPO da Injetora; `null` sem registro hoje. */
  tempo: { ativoMin: number; paradoMin: number } | null;
};

function Cabecalho({ setorId, etapa, etiqueta }: { setorId: SetorId; etapa: Etapa; etiqueta: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
      <span className="inline-flex items-center gap-2.5 text-19 font-bold">
        <span aria-hidden="true" className="size-3 shrink-0 rounded-3" style={{ background: COR_SETOR[setorId] }} />
        {NOME[setorId]}
      </span>
      <EstadoSetor estado={etapa.estado} />
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Meta de ${NOME_FALADO[setorId]}: ${formatarNumero(etapa.meta)} por dia. Abrir metas`}
        onClick={() => abrirPainelRH("metas")}
        className={clsx(
          "h-toque inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-borda-controle px-3 text-14 font-bold text-acao-claro-2 hover:bg-cartao-selecionado",
          EFEITO_TOQUE,
        )}
      >
        <IconeRH nome="metas" tamanho={16} />
        meta {formatarNumero(etapa.meta)}
      </button>
      {etiqueta}
    </div>
  );
}

function MioloInjetora({ dados }: { dados: DadosDoPainel }) {
  const p = dados.paineis.inj;
  if (p.vazio) return <Vazio texto={p.vazio} />;
  const [boas, perdidas, vazios] = p.placas;
  const t = dados.tempo ?? { ativoMin: 0, paradoMin: 0 };
  return (
    <>
      <Bloco titulo="PLACAS">
        <Barra
          partes={p.placas}
          cores={[cores.boa.DEFAULT, cores.perda.DEFAULT, cores.atencao.DEFAULT]}
          rotulo={`Placas: ${boas.texto} boas, ${perdidas.texto} perdas, ${vazios.texto} vazios.`}
        />
      </Bloco>
      <Bloco titulo="TEMPO">
        <Barra
          partes={[
            { rotulo: "ativa", valor: t.ativoMin, texto: formatarDuracao(t.ativoMin) },
            { rotulo: "parada", valor: t.paradoMin, texto: formatarDuracao(t.paradoMin) },
          ]}
          cores={[cores.boa.DEFAULT, cores.atencao.DEFAULT]}
          rotulo={`Ativa ${formatarDuracao(t.ativoMin)}, parada ${formatarDuracao(t.paradoMin)}`}
        />
      </Bloco>
      <Ladrilhos itens={p.ladrilhos} colunas={3} />
    </>
  );
}

function MioloMontagem({ dados }: { dados: DadosDoPainel }) {
  const p = dados.paineis.mon;
  if (p.vazio) return <Vazio texto={p.vazio} />;
  return (
    <>
      <Bloco titulo="OPERADORAS">
        <ul className="flex flex-col gap-1.5" aria-label="Operadoras">
          {p.operadoras.map((o) => (
            <li
              key={o.id}
              title={`${o.nome} · ${o.detalhe}`}
              className="grid min-h-[30px] grid-cols-[72px_minmax(0,1fr)_44px] items-center gap-2.5"
            >
              <span className="truncate text-16 font-bold">{o.nome}</span>
              <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden="true" className="block h-3.5 min-w-0 flex-1 overflow-hidden rounded-full bg-fundo-trilho">
                  <i
                    className="block h-full rounded-full"
                    style={{ width: `${o.largura}%`, background: o.semMesa ? cores.atencao.DEFAULT : cores.setor.mon.DEFAULT }}
                  />
                </span>
                {o.semMesa && (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-14 font-bold text-atencao-claro">
                    <Icone nome="alerta" tamanho={16} />
                    sem mesa
                  </span>
                )}
              </span>
              <b className="text-right font-cond text-22 font-extrabold leading-none">{formatarNumero(o.total)}</b>
            </li>
          ))}
        </ul>
      </Bloco>
      <Bloco titulo="MESAS">
        <ul className="grid grid-cols-2 gap-2 tablet:grid-cols-3" aria-label="Mesas">
          {p.mesas.map((m) =>
            m.ocupada ? (
              <li
                key={m.id}
                data-mesa={m.rotulo}
                className={clsx(
                  "flex min-w-0 flex-col gap-1.5 rounded-12 border border-fundo-trilho bg-fundo px-3 pb-2.5 pt-[9px]",
                  m.esmaecida && "opacity-40",
                )}
              >
                <span className="flex min-h-[22px] items-center justify-between gap-1.5 text-14 font-bold text-texto-apoio">
                  <span>{m.rotulo}</span>
                  <b className="font-cond text-22 font-extrabold leading-none text-texto">{formatarNumero(m.quantidade)}</b>
                </span>
                <span className="flex min-h-[22px] items-center justify-between gap-1.5">
                  <span className="min-w-0 truncate text-16 font-bold" title={m.operadora ?? undefined}>
                    {m.operadora}
                  </span>
                  {m.medida && (
                    <span className="whitespace-nowrap rounded-full bg-azulejo-botao px-2 py-px text-14 font-bold text-acao-claro-2">
                      {m.medida}
                    </span>
                  )}
                </span>
              </li>
            ) : (
              <li
                key={m.id}
                data-mesa={m.rotulo}
                className="flex min-w-0 flex-col gap-1.5 rounded-12 border border-dashed border-atencao-borda-vaga bg-atencao-fundo-vaga px-3 pb-2.5 pt-[9px]"
              >
                <span className="flex min-h-[22px] items-center justify-between gap-1.5 text-14 font-bold text-texto-apoio">
                  <span>{m.rotulo}</span>
                  <Icone nome="alerta" tamanho={18} className="text-atencao-claro" />
                </span>
                <span className="flex min-h-[22px] items-center text-15 font-bold text-atencao-claro">sem operadora</span>
              </li>
            ),
          )}
        </ul>
      </Bloco>
      <Ladrilhos itens={p.ladrilhos} colunas={2} />
    </>
  );
}

function MioloTeste({ dados }: { dados: DadosDoPainel }) {
  const p = dados.paineis.tes;
  if (p.vazio) return <Vazio texto={p.vazio} />;
  const [emb, can, cab] = p.resultado;
  return (
    <>
      <Bloco titulo="RESULTADO" lado={`${formatarNumero(p.testadas)} testadas`}>
        <Barra
          partes={p.resultado}
          cores={[cores.boa.DEFAULT, cores.perda.claro, cores.perda.DEFAULT]}
          rotulo={`${formatarNumero(p.testadas)} testadas: ${emb.texto} embaladas, ${can.texto} caninho, ${cab.texto} cabeçote.`}
        />
      </Bloco>
      <Ladrilhos itens={p.ladrilhos} colunas={2} />
    </>
  );
}

function etiquetaDe(setorId: SetorId, dados: DadosDoPainel): ReactNode {
  if (setorId === "inj") return dados.paineis.inj.etiqueta && <Etiqueta>{dados.paineis.inj.etiqueta}</Etiqueta>;
  const p = dados.paineis[setorId];
  return !p.vazio && p.ultimoEm ? <Etiqueta relogio>última {formatarHora(p.ultimoEm, true)}</Etiqueta> : null;
}

/** Um painel de setor; `className` decide onde ele aparece (seção do PC/tablet ou tela cheia). */
function PainelSetor({ setorId, dados, className }: { setorId: SetorId; dados: DadosDoPainel; className?: string }) {
  const etapa = dados.etapas.find((e) => e.setorId === setorId)!;
  return (
    <article
      aria-label={NOME_FALADO[setorId]}
      data-painel={setorId}
      className={clsx("min-w-0 flex-col gap-4 rounded-16 border px-5 pb-5 pt-[18px] transition-opacity", className)}
    >
      <Cabecalho setorId={setorId} etapa={etapa} etiqueta={etiquetaDe(setorId, dados)} />
      {setorId === "inj" && <MioloInjetora dados={dados} />}
      {setorId === "mon" && <MioloMontagem dados={dados} />}
      {setorId === "tes" && <MioloTeste dados={dados} />}
    </article>
  );
}

// ---------------------------------------------------------------------------
// Seção (PC e tablet) e tela cheia (celular)
// ---------------------------------------------------------------------------

export function SecaoSetores({
  dados,
  setor,
  aoMudarSetor,
}: {
  dados: DadosDoPainel;
  setor: SetorId | null;
  aoMudarSetor?: (s: SetorId | null) => void;
}) {
  const noTablet = setor ?? "inj";
  return (
    <section aria-labelledby="rh-agora-setores" className="hidden flex-col gap-3 tablet:flex">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="rh-agora-setores" className="text-20 font-bold">
          Setores
        </h2>
        {setor && (
          <button
            type="button"
            onClick={() => aoMudarSetor?.(null)}
            className={clsx(
              "h-toque hidden items-center rounded-10 border border-borda-controle px-3.5 text-15 font-semibold hover:bg-cartao-selecionado pc:inline-flex",
              EFEITO_TOQUE,
            )}
          >
            Ver todos
          </button>
        )}
      </div>
      <div
        role="group"
        aria-label="Escolher setor"
        className="flex max-w-full gap-1 self-start overflow-x-auto rounded-12 border border-borda bg-cartao p-1 [scrollbar-width:none] pc:hidden"
      >
        {ORDEM.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={noTablet === s}
            onClick={() => aoMudarSetor?.(s)}
            className={clsx(
              "h-toque inline-flex flex-none items-center gap-2 whitespace-nowrap rounded-9 px-3.5 text-15 font-bold",
              noTablet === s ? "bg-acao text-texto-branco" : "text-texto-2 hover:bg-cartao-selecionado",
              EFEITO_TOQUE,
            )}
          >
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-3" style={{ background: COR_SETOR[s] }} />
            {NOME[s]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 items-start gap-3.5 pc:grid-cols-3">
        {ORDEM.map((s) => (
          <PainelSetor
            key={s}
            setorId={s}
            dados={dados}
            className={clsx(
              noTablet === s ? "flex" : "hidden pc:flex",
              setor === s ? "border-borda bg-cartao pc:border-acao-selecao pc:bg-acao-fundo-foco" : "border-borda bg-cartao",
              setor && setor !== s && "pc:opacity-[.45]",
            )}
          />
        ))}
      </div>
    </section>
  );
}

export function TelaCheiaSetor({
  dados,
  setor,
  aoMudarSetor,
}: {
  dados: DadosDoPainel;
  setor: SetorId | null;
  aoMudarSetor?: (s: SetorId | null) => void;
}) {
  const ehCelular = useEhCelular();
  const etapa = setor ? dados.etapas.find((e) => e.setorId === setor) : undefined;
  const fechar = () => aoMudarSetor?.(null);
  return (
    <Sobreposicao
      aberta={ehCelular && setor !== null}
      aoFechar={fechar}
      titulo={setor ? NOME[setor] : ""}
      forma="painel"
      classeCorpo="flex flex-col gap-3.5 px-4 pb-8 pt-4"
      cabecalho={(idTitulo) => (
        <header className="flex min-h-[60px] flex-none items-center gap-1.5 border-b border-borda-nav bg-nav pl-1.5 pr-4">
          <button
            type="button"
            onClick={fechar}
            className={clsx("inline-flex h-[48px] flex-none items-center gap-1 rounded-12 pl-1.5 pr-3 text-16 font-semibold text-acao-claro", EFEITO_TOQUE)}
          >
            <Icone nome="voltar" tamanho={22} traco={2.5} />
            Agora
          </button>
          <h2 id={idTitulo} className="inline-flex min-w-0 items-center gap-2 text-18 font-bold">
            {setor && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-3" style={{ background: COR_SETOR[setor] }} />}
            <span className="truncate">{setor ? NOME[setor] : ""}</span>
          </h2>
        </header>
      )}
    >
      {setor && etapa && (
        <>
          <ResumoEtapa etapa={etapa} />
          <PainelSetor setorId={setor} dados={dados} className="flex border-borda bg-cartao" />
        </>
      )}
    </Sobreposicao>
  );
}
