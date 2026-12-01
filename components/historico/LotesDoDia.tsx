"use client";

import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Botao } from "@/components/base/Botao";
import type { RespostaCorrecaoLote } from "@/lib/acoes/correcao-registro";
import type { TotaisCorrigidos } from "@/lib/dominio/correcoes-regras";
import type { LoteDoHistorico, MedidaDoLote } from "@/lib/dominio/historico";
import { formatarHora, formatarNumero, plural } from "@/lib/formatar";
import { novoUuid } from "@/lib/uuid";

// Lotes (Injetora) e pacotes (Teste) do dia no detalhe do histórico: cada um com a hora em que abriu e fechou, por que
// fechou e o que entrou de cada tamanho (o lote aceita mais de um tamanho: trocar não fecha). RH e Admin corrigem
// os números de um lote ("Corrigir"): a correção grava linhas novas no lote, com motivo, como a correção do dia.

type SetorComLote = "inj" | "tes";

export type LotesDoDiaProps = {
  setor: SetorComLote;
  lotes: LoteDoHistorico[];
  /** Medidas ativas (para acrescentar um tamanho na correção). */
  medidas: readonly { id: number; metros: number }[];
  /** A Server Action `corrigirLote` (só com sessão de RH ou Admin); sem ela, o "Corrigir" não aparece. */
  corrigir?: CorrigirLote;
};

export type CorrigirLote = (entrada: unknown) => Promise<RespostaCorrecaoLote>;

const MOTIVO: Record<NonNullable<LoteDoHistorico["motivo"]>, string> = {
  manual: "fechado à mão",
  troca_medida: "fechado na troca",
  fim_do_dia: "fechado no fim do dia",
  virada_do_dia: "fechado na virada do dia",
};

const PERDAS_INJ = [
  ["inj_perda_cab_meio", "Cab. meio"],
  ["inj_perda_cab_total", "Cab. total"],
  ["inj_perda_can_meio", "Can. meio"],
  ["inj_perda_can_total", "Can. total"],
] as const;

const nomeDoLote = (setor: SetorComLote) => (setor === "inj" ? "Lote" : "Pacote");

function linhaDaMedida(setor: SetorComLote, m: MedidaDoLote): string {
  if (setor === "inj") {
    return `${formatarNumero(m.placas)} ${m.placas === 1 ? "placa boa" : "placas boas"} · ${plural(m.perdas, "perda")}`;
  }
  return `${plural(m.pacotes, "pacote")} · ${formatarNumero(m.placas)} placas · ${plural(m.perdas, "defeito")}`;
}

export function LotesDoDia({ setor, lotes, medidas, corrigir }: LotesDoDiaProps) {
  const [corrigindo, setCorrigindo] = useState<string | null>(null);
  if (!lotes.length) return null;
  const nome = nomeDoLote(setor);
  return (
    <section aria-label={setor === "inj" ? "Lotes do dia" : "Pacotes do dia"} className="flex flex-col gap-2">
      <span className="text-15 font-bold">{setor === "inj" ? "Lotes do dia" : "Pacotes do dia"}</span>
      <ul className="flex flex-col gap-2">
        {lotes.map((l) => (
          <li key={l.id} className="flex flex-col gap-2 rounded-12 border border-fundo-trilho bg-fundo px-3.5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-16 font-bold">
                  {nome} {l.sequencia}
                  <span className="ml-2 text-14 font-normal text-texto-apoio">
                    {formatarHora(l.abertoEm)}
                    {l.fechadoEm ? `–${formatarHora(l.fechadoEm)} · ${l.motivo ? MOTIVO[l.motivo] : "fechado"}` : " · aberto"}
                  </span>
                </span>
              </div>
              {corrigir && corrigindo !== l.id && (
                <Botao variante="secundario" altura={44} icone="editar" onClick={() => setCorrigindo(l.id)}>
                  Corrigir
                </Botao>
              )}
            </div>
            {corrigir && corrigindo === l.id ? (
              <FormularioDoLote
                setor={setor}
                lote={l}
                medidas={medidas}
                corrigir={corrigir}
                aoFechar={() => setCorrigindo(null)}
              />
            ) : l.porMedida.length ? (
              <ul className="flex flex-col gap-1">
                {l.porMedida.map((m) => (
                  <li key={m.medidaId} className="flex flex-wrap items-baseline gap-x-3 text-15">
                    <span className="min-w-[3.5em] font-bold text-acao-claro-2">{formatarNumero(m.medida)} m</span>
                    <span className="text-texto-2">{linhaDaMedida(setor, m)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-14 text-texto-apoio">Nenhum registro neste {nome.toLowerCase()}.</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Formulário de correção do lote
// ---------------------------------------------------------------------------

type ValoresInj = { boas: number; vazios: number; perdas: Record<(typeof PERDAS_INJ)[number][0], number> };
type ValoresTes = { pacotes: number; placasPorPacote: number; caninho: number; cabecote: number };
type Valores = Record<number, ValoresInj | ValoresTes>;

const q = (m: MedidaDoLote | undefined, t: keyof MedidaDoLote["porTipo"]) => m?.porTipo[t]?.quantidade ?? 0;

function valoresIniciais(setor: SetorComLote, m: MedidaDoLote | undefined): ValoresInj | ValoresTes {
  if (setor === "inj") {
    return {
      boas: q(m, "inj_boa2") + q(m, "inj_boa1"),
      vazios: q(m, "inj_vazio"),
      perdas: {
        inj_perda_cab_meio: q(m, "inj_perda_cab_meio"),
        inj_perda_cab_total: q(m, "inj_perda_cab_total"),
        inj_perda_can_meio: q(m, "inj_perda_can_meio"),
        inj_perda_can_total: q(m, "inj_perda_can_total"),
      },
    };
  }
  const pac = q(m, "tes_pacote");
  const placas = m?.porTipo.tes_pacote?.placas ?? 0;
  return {
    pacotes: pac,
    placasPorPacote: pac > 0 ? Math.max(1, Math.min(30, Math.round(placas / pac))) : 10,
    caninho: q(m, "tes_defeito_caninho"),
    cabecote: q(m, "tes_defeito_cabecote"),
  };
}

const ERROS: Record<string, string> = {
  motivo_vazio: "Escreva o motivo da correção.",
  sem_mudanca: "Nenhum número mudou.",
  sem_saldo: "Não há pacotes no estoque para tirar.",
  nao_encontrado: "Este lote não existe mais. Recarregue a página.",
  dia_invalido: "Não dá para corrigir um dia que ainda não chegou.",
  sem_permissao: "Só o RH e a Administração podem corrigir.",
  invalido: "Confira os números (inteiros, de 0 para cima).",
};

function FormularioDoLote({
  setor,
  lote,
  medidas,
  corrigir,
  aoFechar,
}: {
  setor: SetorComLote;
  lote: LoteDoHistorico;
  medidas: readonly { id: number; metros: number }[];
  corrigir: CorrigirLote;
  aoFechar: () => void;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [id] = useState(() => novoUuid());
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ids, setIds] = useState<number[]>(() => lote.porMedida.map((m) => m.medidaId));
  const [valores, setValores] = useState<Valores>(() =>
    Object.fromEntries(lote.porMedida.map((m) => [m.medidaId, valoresIniciais(setor, m)])),
  );
  const faltam = medidas.filter((m) => !ids.includes(m.id));
  const metros = (medidaId: number) =>
    medidas.find((m) => m.id === medidaId)?.metros ?? lote.porMedida.find((m) => m.medidaId === medidaId)?.medida ?? medidaId;

  function mudar(medidaId: number, campo: string, valor: number) {
    setValores((v) => {
      const atual = v[medidaId] ?? valoresIniciais(setor, undefined);
      if (campo.startsWith("inj_perda")) {
        const inj = atual as ValoresInj;
        return { ...v, [medidaId]: { ...inj, perdas: { ...inj.perdas, [campo]: valor } } };
      }
      return { ...v, [medidaId]: { ...atual, [campo]: valor } };
    });
  }

  function acrescentar(medidaId: number) {
    setIds((x) => [...x, medidaId]);
    setValores((v) => ({ ...v, [medidaId]: valoresIniciais(setor, undefined) }));
  }

  function salvar() {
    setErro(null);
    const totais: TotaisCorrigidos =
      setor === "inj"
        ? { inj: ids.map((medidaId) => ({ medidaId, ...(valores[medidaId] as ValoresInj) })) }
        : { tes: ids.map((medidaId) => ({ medidaId, ...(valores[medidaId] as ValoresTes) })) };
    iniciar(async () => {
      const r = await corrigir({ id, loteId: lote.id, motivo, totais });
      if (!r.ok) {
        setErro(ERROS[r.erro] ?? "Não foi possível salvar.");
        return;
      }
      aoFechar();
      router.refresh();
    });
  }

  const campo = (medidaId: number, chave: string, rotulo: string, valor: number, min = 0, max = 100_000) => (
    <label key={chave} className="flex min-w-0 flex-col gap-1 text-14 text-texto-apoio">
      {rotulo}
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={valor}
        onChange={(e) => mudar(medidaId, chave, Math.max(min, Math.min(max, Math.trunc(Number(e.target.value) || 0))))}
        className="h-11 w-full min-w-0 rounded-10 border border-borda-controle bg-cartao px-3 text-17 font-bold text-texto"
      />
    </label>
  );

  return (
    <div role="group" aria-label={`Corrigir ${nomeDoLote(setor).toLowerCase()} ${lote.sequencia}`} className="flex flex-col gap-3">
      {ids.map((medidaId) => {
        const v = valores[medidaId] ?? valoresIniciais(setor, undefined);
        return (
          <fieldset key={medidaId} className="flex flex-col gap-2 rounded-10 border border-borda px-3 py-2.5">
            <legend className="px-1 text-15 font-bold text-acao-claro-2">{formatarNumero(metros(medidaId))} m</legend>
            <div className={clsx("grid gap-2", setor === "inj" ? "grid-cols-2 tablet:grid-cols-6" : "grid-cols-2 tablet:grid-cols-4")}>
              {setor === "inj"
                ? [
                    campo(medidaId, "boas", "Boas", (v as ValoresInj).boas),
                    campo(medidaId, "vazios", "Cabeça vazia", (v as ValoresInj).vazios),
                    ...PERDAS_INJ.map(([t, r]) => campo(medidaId, t, r, (v as ValoresInj).perdas[t])),
                  ]
                : [
                    campo(medidaId, "pacotes", "Pacotes", (v as ValoresTes).pacotes),
                    campo(medidaId, "placasPorPacote", "Placas/pacote", (v as ValoresTes).placasPorPacote, 1, 30),
                    campo(medidaId, "caninho", "Def. caninho", (v as ValoresTes).caninho),
                    campo(medidaId, "cabecote", "Def. cabeçote", (v as ValoresTes).cabecote),
                  ]}
            </div>
          </fieldset>
        );
      })}
      {faltam.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-14 text-texto-apoio">Acrescentar tamanho:</span>
          {faltam.map((m) => (
            <Botao key={m.id} variante="contorno" altura={44} icone="mais" onClick={() => acrescentar(m.id)}>
              {formatarNumero(m.metros)} m
            </Botao>
          ))}
        </div>
      )}
      <label className="flex flex-col gap-1 text-14 text-texto-apoio">
        Motivo (obrigatório)
        <textarea
          value={motivo}
          maxLength={500}
          rows={2}
          onChange={(e) => setMotivo(e.target.value)}
          className="min-h-[64px] rounded-10 border border-borda-controle bg-cartao px-3 py-2 text-16 text-texto"
        />
      </label>
      {erro && (
        <span role="alert" className="text-15 font-semibold text-atencao-claro">
          {erro}
        </span>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Botao variante="texto" altura={44} onClick={aoFechar} disabled={pendente}>
          Cancelar
        </Botao>
        <Botao variante="primario" altura={44} onClick={salvar} carregando={pendente} disabled={!motivo.trim()}>
          Salvar correção
        </Botao>
      </div>
    </div>
  );
}
