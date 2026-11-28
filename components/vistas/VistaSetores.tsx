import clsx from "clsx";
import Link from "next/link";

import { Icone } from "@/components/base";
import { BotaoVoltar } from "@/components/base/BotaoVoltar";
import { Logo } from "@/components/Logo";
import { Relogio } from "@/components/casca/Relogio";
import { AnelMeta } from "@/components/graficos/AnelMeta";
import type { SetorId } from "@/lib/dominio/tablets";
import { ROTA_SETOR } from "@/lib/dominio/tablets";
import { formatarHora, formatarNumero } from "@/lib/formatar";
import { cores } from "@/lib/tema/tokens";

// Fábrica · "Escolha o setor" (SCRUM-46 e SCRUM-48), quadros Tela-Setores-*. Vista pura: recebe os números
// prontos (a página e a galeria entregam). Um cartão por setor, inteiro um link; faixa âmbar com os setores
// parados agora; cartão parado em âmbar com pílula e linha de apoio. 3 colunas a partir de 1280 (posto);
// abaixo, faixas (tablet em pé) e cartões empilhados (celular).

/** A situação de parada que a tela mostra, com os minutos já contados. */
export type ParadaDoCartao =
  | { tipo: "pausado"; motivo: string; desde: string; minutos: number }
  | { tipo: "parado_sem_motivo"; desde: string; minutos: number };

export type CartaoSetorProps = {
  setorId: SetorId;
  nome: string;
  /** `null` = sem leitura (erro): números viram "—". */
  valor: number | null;
  meta: number | null;
  pct: number | null;
  faltam: number | null;
  acima: number | null;
  ritmo: number | null;
  /** `HH:MM`, `batida` ou `—`. */
  previsao: string;
  parada: ParadaDoCartao | null;
};

export type VistaSetoresProps = {
  estado: "pronto" | "carregando" | "erro";
  setores: readonly CartaoSetorProps[];
  /** Galeria: relógio parado ("Terça, 03/11 · 15:36"). */
  relogioFixo?: string;
};

const DESCRICAO: Record<SetorId, string> = {
  inj: "Produção de placas",
  mon: "Placas montadas nas mesas",
  tes: "Teste de pressão e pacotes",
};

const UNIDADE: Record<SetorId, string> = {
  inj: "Placas boas",
  mon: "Placas montadas",
  tes: "Placas embaladas",
};

const COR: Record<SetorId, string> = {
  inj: cores.setor.inj.DEFAULT,
  mon: cores.setor.mon.DEFAULT,
  tes: cores.setor.tes.DEFAULT,
};

const BORDA_TOPO: Record<SetorId, string> = {
  inj: "border-t-setor-inj",
  mon: "border-t-setor-mon",
  tes: "border-t-setor-tes",
};

const QUADRADO: Record<SetorId, string> = {
  inj: "bg-setor-inj",
  mon: "bg-setor-mon",
  tes: "bg-setor-tes",
};

function linhaDaMeta(s: CartaoSetorProps): string {
  if (s.valor === null || s.meta === null) return "—";
  if (s.valor === 0) return "Sem produção hoje";
  if (s.valor >= s.meta) return `de ${formatarNumero(s.meta)} · meta batida`;
  return `de ${formatarNumero(s.meta)} placas`;
}

/** "Parada · sem motivo · 12 min" / "Pausado · Manutenção › Compressor / ar · 5 min". */
export function textoDaPilula(p: ParadaDoCartao): string {
  return p.tipo === "pausado" ? `Pausado · ${p.motivo} · ${p.minutos} min` : `Parada · sem motivo · ${p.minutos} min`;
}

function textoDeApoio(p: ParadaDoCartao): string {
  return p.tipo === "pausado"
    ? `desde ${formatarHora(p.desde)} · o operador pausou`
    : `nada registrado desde ${formatarHora(p.desde)} · o tablet está pedindo o motivo`;
}

function Cabecalho({ relogioFixo }: { relogioFixo?: string }) {
  return (
    <header className="flex flex-none flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-borda-nav px-4 py-3 tablet:min-h-[88px] tablet:flex-nowrap tablet:px-6 tablet:py-0 posto:px-7">
      <div className="flex min-w-0 items-center gap-3.5 tablet:gap-5">
        <BotaoVoltar href="/area" rotulo="Voltar para o início" />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-14 font-bold uppercase tracking-[.12em] text-texto-apoio">Fábrica</span>
          <h1 className="font-cond text-28 font-extrabold leading-none tablet:text-32">Escolha o setor</h1>
        </div>
      </div>
      <div className="flex items-center gap-5">
        <Relogio
          fixo={relogioFixo}
          className="whitespace-nowrap font-cond text-18 font-bold text-texto-2 tablet:text-30"
        />
        <Logo forma="simbolo" tamanho={52} className="hidden tablet:block" />
      </div>
    </header>
  );
}

function FaixaParados({ setores }: { setores: readonly CartaoSetorProps[] }) {
  const parados = setores.filter((s) => s.parada);
  if (parados.length === 0) return null;
  const titulo = parados.length === 1 ? "1 setor parado agora" : `${parados.length} setores parados agora`;
  return (
    <section
      role="status"
      aria-label="Setores parados agora"
      className="flex flex-none flex-wrap items-center gap-x-3 gap-y-2.5 border-b-2 border-atencao-borda-forte bg-atencao-fundo px-4 py-3 tablet:gap-x-4 tablet:px-6 posto:px-7"
    >
      <span className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-12 bg-atencao text-atencao-sobre tablet:h-11 tablet:w-11">
        <Icone nome="alerta" tamanho={24} traco={2.4} />
      </span>
      <span className="whitespace-nowrap font-cond text-22 font-extrabold leading-tight text-atencao-claro-2 tablet:text-26">
        {titulo}
      </span>
      <div className="flex min-w-0 basis-full flex-col gap-2.5 tablet:flex-row tablet:flex-wrap posto:flex-1 posto:basis-auto">
        {parados.map((s) => {
          const p = s.parada!;
          const motivo = p.tipo === "pausado" ? p.motivo : "Sem motivo · o tablet está pedindo";
          return (
            <Link
              key={s.setorId}
              href={ROTA_SETOR[s.setorId]}
              className={clsx(
                "flex min-h-[56px] min-w-0 items-center gap-3 rounded-12 border bg-atencao-folha px-4 py-1.5 text-texto hover:bg-atencao-azulejo",
                p.tipo === "pausado" ? "border-atencao-borda" : "border-atencao",
              )}
            >
              <i aria-hidden="true" className={clsx("h-3 w-3 flex-none rounded-3", QUADRADO[s.setorId])} />
              <span className="flex min-w-0 flex-1 flex-col tablet:flex-none">
                <b className="text-17 font-bold">{s.nome}</b>
                <span className="truncate text-15 text-atencao-claro-2">{motivo}</span>
              </span>
              <span className="ml-1 whitespace-nowrap font-cond text-22 font-extrabold text-atencao-claro">
                {p.minutos} min
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function Mini({ rotulo, valor, verde }: { rotulo: string; valor: string; verde?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-12 border border-fundo-trilho bg-fundo p-2.5 tablet:px-4 tablet:py-3 posto:px-3 posto:py-2.5">
      <span className="truncate text-14 font-semibold text-texto-apoio">{rotulo}</span>
      <span
        className={clsx(
          "font-cond text-22 font-extrabold leading-none tablet:text-30 posto:text-26",
          verde ? "text-boa-claro" : "text-texto",
        )}
      >
        {valor}
      </span>
    </div>
  );
}

function CartaoSetor({ s }: { s: CartaoSetorProps }) {
  const p = s.parada;
  const pctTxt = s.pct === null ? "—" : `${s.pct}%`;
  const rotuloAnel =
    s.pct === null || s.meta === null
      ? `${s.nome}: sem leitura`
      : `${s.nome}: ${pctTxt} da meta de ${formatarNumero(s.meta)} placas`;
  const acima = s.acima !== null;
  return (
    <Link
      href={ROTA_SETOR[s.setorId]}
      className={clsx(
        "grid min-w-0 grid-cols-1 gap-3.5 rounded-18 border border-t-[6px] p-[18px] text-texto [grid-template-areas:'tit''corpo''btn']",
        "tablet:grid-cols-[minmax(0,1fr)_280px] tablet:content-center tablet:items-center tablet:gap-x-6 tablet:gap-y-5 tablet:rounded-22 tablet:px-[26px] tablet:py-[22px] tablet:[grid-template-areas:'tit_btn''corpo_corpo']",
        "posto:flex posto:flex-col posto:items-stretch posto:gap-[18px] posto:p-[26px]",
        p ? "border-atencao-borda bg-atencao-fundo-cartao hover:bg-atencao-fundo-cartao-hover" : "border-borda bg-cartao hover:bg-cartao-hover",
        BORDA_TOPO[s.setorId],
      )}
    >
      <div className="flex min-w-0 flex-col gap-1.5 [grid-area:tit]">
        <span className="font-cond text-30 font-extrabold leading-none tablet:text-40">{s.nome}</span>
        <span className="text-15 text-texto-3 tablet:text-17">{DESCRICAO[s.setorId]}</span>
        {p && (
          <>
            <span
              className={clsx(
                "mt-1.5 inline-flex max-w-full items-center gap-2 self-start rounded-full border px-3 py-1.5 text-14 font-bold leading-tight tablet:text-15",
                p.tipo === "pausado"
                  ? "border-atencao-borda-forte bg-atencao-fundo text-atencao-claro"
                  : "border-atencao bg-atencao text-atencao-sobre",
              )}
            >
              <i aria-hidden="true" className="h-2.5 w-2.5 flex-none rounded-full bg-current" />
              {textoDaPilula(p)}
            </span>
            <span className="text-14 font-semibold text-atencao-claro-2">{textoDeApoio(p)}</span>
          </>
        )}
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3.5 [grid-area:corpo] tablet:grid-cols-[auto_minmax(0,1fr)] tablet:items-center tablet:gap-7 posto:flex posto:flex-1 posto:flex-col posto:justify-center posto:gap-[18px]">
        <div className="flex min-w-0 items-center gap-4 tablet:gap-5">
          <AnelMeta
            pct={s.pct}
            rotulo={rotuloAnel}
            cor={COR[s.setorId]}
            className="size-[96px] tablet:size-[120px] posto:size-[128px]"
            centro={
              <span className="flex flex-col items-center gap-0.5">
                <span className="font-cond text-24 font-extrabold leading-none tablet:text-30 posto:text-32">{pctTxt}</span>
                <span className="text-14 text-texto-apoio">da meta</span>
              </span>
            }
          />
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-14 text-texto-apoio tablet:text-16">{UNIDADE[s.setorId]} hoje</span>
            <span className="font-cond text-60 font-extrabold leading-[.9] tablet:text-88">
              {s.valor === null ? "—" : formatarNumero(s.valor)}
            </span>
            <span className="text-14 text-texto-3 tablet:text-16">{linhaDaMeta(s)}</span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Mini
            rotulo={acima ? "Acima" : "Faltam"}
            valor={acima ? `+${formatarNumero(s.acima!)}` : s.faltam === null ? "—" : formatarNumero(s.faltam)}
            verde={acima}
          />
          <Mini rotulo="Ritmo" valor={s.ritmo === null ? "—" : `${formatarNumero(s.ritmo)}/h`} />
          <Mini rotulo="Bate a meta" valor={s.previsao} />
        </div>
      </div>

      <span className="flex h-14 items-center justify-center gap-2.5 rounded-14 bg-acao text-18 font-bold text-texto-branco [grid-area:btn] tablet:h-16 tablet:text-20 posto:h-[60px]">
        Abrir {s.nome}
        <Icone nome="seta-direita" tamanho={22} traco={2.5} />
      </span>
    </Link>
  );
}

function CartaoEsqueleto() {
  return (
    <div
      aria-hidden="true"
      className="min-h-[360px] animate-pulse rounded-18 border border-borda bg-cartao motion-reduce:animate-none tablet:min-h-[200px] tablet:rounded-22 posto:min-h-0"
    />
  );
}

export function VistaSetores({ estado, setores, relogioFixo }: VistaSetoresProps) {
  return (
    <div className="casca-cabe bg-fundo text-texto">
      <Cabecalho relogioFixo={relogioFixo} />
      {estado === "pronto" && <FaixaParados setores={setores} />}
      <main
        aria-busy={estado === "carregando"}
        className="casca-cabe-miolo flex min-h-0 flex-col gap-3 p-3 tablet:px-6 tablet:pb-6 tablet:pt-5 posto:p-7"
      >
        {estado === "erro" && (
          <p role="status" className="text-15 font-semibold text-atencao-claro">
            Não foi possível atualizar
          </p>
        )}
        <div className="grid flex-[1_0_auto] grid-cols-1 gap-3 tablet:auto-rows-[minmax(0,1fr)] tablet:gap-4 posto:grid-cols-3 posto:gap-5">
          {estado === "carregando"
            ? [0, 1, 2].map((i) => <CartaoEsqueleto key={i} />)
            : setores.map((s) => <CartaoSetor key={s.setorId} s={s} />)}
        </div>
      </main>
    </div>
  );
}
