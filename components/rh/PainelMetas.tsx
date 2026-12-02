"use client";

import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";

import { Botao } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { IconeRH } from "@/components/rh/IconeRH";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import { useSobreposicaoNaUrl } from "@/hooks/useParametroUrl";
import { salvarMetas } from "@/lib/acoes/metas";
import type { PainelMetas as Dados } from "@/lib/consultas/metas-painel";
import { contaDoSetor, minimoDiasUteis } from "@/lib/dominio/metas-mes";
import type { SetorId } from "@/lib/dominio/tablets";
import { formatarNumero } from "@/lib/formatar";
import { COR_SETOR } from "@/lib/graficos/cores";
import { META_DIA } from "@/lib/validacao/metas";

// Painel Metas (SCRUM-80; RH2-Painel-Metas): abre por cima de qualquer tela do RH com `?painel=metas`. Dias úteis do
// mês, meta por dia de cada setor e "Meta por tamanho" ficam em rascunho; cada toque recalcula mês, barras, faltam e
// precisa por dia. "Salvar metas" grava (`salvarMetas`) e mantém o painel aberto; fechar descarta o rascunho.

const NOME: Record<SetorId, { nome: string; conta: string }> = {
  inj: { nome: "Injetora", conta: "placas boas" },
  mon: { nome: "Montagem", conta: "placas montadas" },
  tes: { nome: "Teste & Embalagem", conta: "placas embaladas" },
};

const MENSAGEM: Record<string, string> = {
  dias_uteis_invalidos: "Os dias úteis não podem ser menores que os dias já passados.",
  dado_invalido: "Confira os valores e tente de novo.",
  medida_invalida: "Uma das medidas não existe mais. Feche e abra de novo.",
};

type Rascunho = { diasUteis: number; porSetor: Record<SetorId, number>; porMedida: Record<number, number | null> };

function doBanco(d: Dados): Rascunho {
  return {
    diasUteis: d.diasUteis,
    porSetor: Object.fromEntries(d.setores.map((s) => [s.setorId, s.metaDia])) as Record<SetorId, number>,
    porMedida: Object.fromEntries(d.medidas.map((m) => [m.id, m.placasDia])),
  };
}

const igual = (a: Rascunho, b: Rascunho) => JSON.stringify(a) === JSON.stringify(b);

function Stepper({ valor, minimo, maximo, passo, rotulo, aoMudar }: { valor: number; minimo: number; maximo: number; passo: number; rotulo: string; aoMudar: (v: number) => void }) {
  const tecla = clsx(
    "inline-flex size-12 shrink-0 items-center justify-center rounded-12 border border-borda-controle bg-azulejo-botao text-22 text-texto disabled:opacity-40 tablet:size-11",
    EFEITO_TOQUE,
  );
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={tecla} aria-label={`Diminuir ${rotulo}`} disabled={valor - passo < minimo} onClick={() => aoMudar(Math.max(minimo, valor - passo))}>
        −
      </button>
      <span className="min-w-[3.5ch] text-center font-cond text-26 font-extrabold tabular-nums" aria-label={rotulo}>
        {formatarNumero(valor)}
      </span>
      <button type="button" className={tecla} aria-label={`Aumentar ${rotulo}`} disabled={valor + passo > maximo} onClick={() => aoMudar(Math.min(maximo, valor + passo))}>
        +
      </button>
    </div>
  );
}

function Barra({ rotulo, valor, meta, pct }: { rotulo: string; valor: number; meta: number; pct: number | null }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between text-14 text-texto-apoio">
        <span>{rotulo}</span>
        <span>
          <b className="text-18 text-texto">{formatarNumero(valor)}</b> / {formatarNumero(meta)}
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-borda" role="presentation">
        <div className="h-full rounded-full bg-acao" style={{ width: `${pct ?? 0}%` }} />
      </div>
    </div>
  );
}

function Corpo({ dados, aoFechar }: { dados: Dados; aoFechar: () => void }) {
  const salvo = useMemo(() => doBanco(dados), [dados]);
  const [r, setR] = useState<Rascunho>(salvo);
  const [base, setBase] = useState<Rascunho>(salvo);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmou, setConfirmou] = useState(false);
  const [medidasAbertas, setMedidasAbertas] = useState(false);
  const mudou = !igual(r, base);
  const minimo = minimoDiasUteis(dados.decorridos);

  async function salvar() {
    setSalvando(true);
    setErro(null);
    const porSetor: Partial<Record<SetorId, number>> = {};
    for (const s of dados.setores) if (r.porSetor[s.setorId] !== base.porSetor[s.setorId]) porSetor[s.setorId] = r.porSetor[s.setorId];
    const porMedida: Record<string, number | null> = {};
    for (const m of dados.medidas) if (r.porMedida[m.id] !== base.porMedida[m.id]) porMedida[String(m.id)] = r.porMedida[m.id] ?? null;
    try {
      const res = await salvarMetas({ diasUteis: r.diasUteis, porSetor, porMedida });
      if (res.ok) {
        setBase(r);
        setConfirmou(true);
        // A tela de baixo (legenda "% da meta", selo "meta N") lê de novo.
        window.dispatchEvent(new Event("aquapulse:metas-salvas"));
      } else setErro(MENSAGEM[res.erro] ?? "Não foi possível salvar.");
    } catch {
      setErro("Não foi possível salvar. Confira a conexão e tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Sobreposicao
      aberta
      aoFechar={aoFechar}
      titulo={
        <>
          <IconeRH nome="metas" tamanho={24} className="mr-2.5 hidden align-[-3px] text-texto-apoio tablet:inline-block" />
          Metas
        </>
      }
      forma="painel"
      largura={480}
      classeCorpo="flex flex-col gap-4"
      rodape={
        <>
          <span className="mr-auto hidden text-14 text-texto-apoio tablet:inline">Só o RH altera · vai para os tablets</span>
          {confirmou && !mudou && <span className="text-15 font-semibold text-acao-claro">✓ Metas salvas</span>}
          <Botao
            variante="secundario"
            altura={48}
            disabled={!mudou || salvando}
            onClick={() => {
              setR(base);
              setConfirmou(false);
              setErro(null);
            }}
          >
            Desfazer
          </Botao>
          <Botao variante="primario" altura={48} carregando={salvando} disabled={!mudou} onClick={salvar} data-salvar-metas="">
            Salvar metas
          </Botao>
        </>
      }
    >
      <section className="flex items-center justify-between gap-3 rounded-14 border border-borda bg-fundo px-4 py-3">
        <div className="flex flex-col">
          <span className="text-14 font-semibold uppercase tracking-wide text-texto-apoio">Dias úteis</span>
          <span className="text-15 text-texto-apoio">
            {dados.mes} · {Math.max(0, r.diasUteis - dados.decorridos)} restantes
          </span>
        </div>
        <Stepper valor={r.diasUteis} minimo={minimo} maximo={31} passo={1} rotulo="dias úteis" aoMudar={(v) => { setR({ ...r, diasUteis: v }); setConfirmou(false); }} />
      </section>

      {dados.setores.map((s) => {
        const metaDia = r.porSetor[s.setorId];
        const c = contaDoSetor({ ...s, metaDia, diasUteis: r.diasUteis, decorridos: dados.decorridos });
        return (
          <section key={s.setorId} data-setor={s.setorId} className="flex flex-col gap-3 rounded-14 border border-borda border-t-4 bg-fundo p-4" style={{ borderTopColor: COR_SETOR[s.setorId] }}>
            <header className="flex flex-col">
              <h3 className="text-18 font-bold">{NOME[s.setorId].nome}</h3>
              <span className="text-14 text-texto-apoio">{NOME[s.setorId].conta}</span>
            </header>
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-14 font-semibold uppercase text-texto-apoio">Por dia</span>
                <Stepper valor={metaDia} minimo={META_DIA.minimo} maximo={META_DIA.maximo} passo={META_DIA.passo} rotulo={`meta por dia da ${NOME[s.setorId].nome}`} aoMudar={(v) => { setR({ ...r, porSetor: { ...r.porSetor, [s.setorId]: v } }); setConfirmou(false); }} />
              </div>
              <div className="flex flex-col items-end">
                <span className="text-14 font-semibold uppercase text-texto-apoio">Mês</span>
                <b className="font-cond text-30 font-extrabold tabular-nums" data-mes={s.setorId}>{formatarNumero(c.metaMes)}</b>
                <span className="text-14 text-texto-apoio">
                  {formatarNumero(metaDia)} × {r.diasUteis} dias
                </span>
              </div>
            </div>
            <Barra rotulo="hoje" valor={s.hoje} meta={metaDia} pct={c.barraHoje} />
            <Barra rotulo="mês" valor={s.feitoAteOntem} meta={c.metaMes} pct={c.barraMes} />
            <p className="rounded-12 bg-azulejo-botao px-3 py-2 text-14">
              faltam <b className="text-20">{formatarNumero(c.faltam)}</b> · precisa{" "}
              <b className="text-20">{c.precisaDia === null ? "—" : formatarNumero(c.precisaDia)}</b> por dia
            </p>
          </section>
        );
      })}

      <section className="flex flex-col gap-3">
        <button type="button" aria-expanded={medidasAbertas} onClick={() => setMedidasAbertas(!medidasAbertas)} className={clsx("h-[52px] w-full rounded-12 border border-borda-controle bg-azulejo-botao px-4 text-left text-16 font-semibold", EFEITO_TOQUE)}>
          Meta por tamanho · opcional
        </button>
        {medidasAbertas && (
          <div className="grid grid-cols-2 gap-3">
            {dados.medidas.map((m) => (
              <label key={m.id} className="flex flex-col gap-1 text-14 text-texto-apoio">
                {m.rotulo}
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={META_DIA.passo}
                  value={r.porMedida[m.id] ?? ""}
                  onChange={(e) => {
                    const v = e.target.value === "" ? null : Math.max(0, Math.round(Number(e.target.value)));
                    setR({ ...r, porMedida: { ...r.porMedida, [m.id]: v === 0 ? null : v } });
                    setConfirmou(false);
                  }}
                  className="h-11 w-[120px] rounded-12 border border-borda-controle bg-fundo px-3 text-16 text-texto"
                />
              </label>
            ))}
          </div>
        )}
      </section>

      {erro && (
        <p role="alert" className="text-14 font-semibold text-perda-claro">
          {erro}
        </p>
      )}
    </Sobreposicao>
  );
}

/** Aberto: busca os dados ao montar (cada abertura recomeça do banco, pois o componente some ao fechar). */
function PainelAberto({ aoFechar }: { aoFechar: () => void }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    const aborta = new AbortController();
    fetch("/api/rh/metas", { signal: aborta.signal, cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<Dados>) : Promise.reject(new Error(String(res.status)))))
      .then(setDados)
      .catch((e: unknown) => {
        if ((e as { name?: string }).name !== "AbortError") setFalhou(true);
      });
    return () => aborta.abort();
  }, []);

  if (falhou) {
    return (
      <Sobreposicao aberta aoFechar={aoFechar} titulo="Metas" forma="painel" largura={480}>
        <p role="alert" className="text-16">Não foi possível carregar as metas. Feche e abra de novo.</p>
      </Sobreposicao>
    );
  }
  return dados ? <Corpo dados={dados} aoFechar={aoFechar} /> : null;
}

/** O painel inteiro: aberto pela URL (`?painel=metas`). */
export function PainelMetas() {
  const { aberta, fechar } = useSobreposicaoNaUrl("painel", "metas");
  return aberta ? <PainelAberto aoFechar={fechar} /> : null;
}
