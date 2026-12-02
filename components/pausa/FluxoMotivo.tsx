"use client";

import clsx from "clsx";
import { useId } from "react";

import { Icone, type NomeIcone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { NOMES_DE_ICONE } from "@/components/base/Icone";
import type { CategoriaDePausa } from "@/lib/consultas/setor";
import { descricaoObrigatoria, type Escolha } from "@/lib/tablet/pausa";

// "Por que parou?" (SCRUM-60): categoria → motivo da categoria → descrição opcional, porte botões (o aviso do
// tablet). Controlado: a escolha fica com quem usa (o rodapé do aviso precisa dela). Escolher categoria limpa o
// motivo. Em "Outro" (categoria sem lista) o 2º passo some e a descrição vira "2. O QUE ACONTECEU?".
// Arranjo pela largura (`.pz-cats`, `.pz-mots`): categorias 2 / 4 / 7 colunas, motivos 1 / 2 / 4.

export type FluxoMotivoProps = {
  categorias: readonly CategoriaDePausa[];
  valor: Escolha;
  aoMudar: (e: Escolha) => void;
  /** Placeholder da descrição (por setor). */
  exemplo: string;
};

const FOCO = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-texto";

const iconeDa = (c: CategoriaDePausa): NomeIcone =>
  (NOMES_DE_ICONE as readonly string[]).includes(c.icone) ? (c.icone as NomeIcone) : "pausa";

function Passo({ id, children }: { id: string; children: string }) {
  return (
    <h3 id={id} className="m-0 text-15 font-bold tracking-[.08em] text-atencao-claro">
      {children}
    </h3>
  );
}

export function FluxoMotivo({ categorias, valor, aoMudar, exemplo }: FluxoMotivoProps) {
  const id = useId();
  const cat = categorias.find((c) => c.id === valor.categoriaId) ?? null;
  const temLista = Boolean(cat && cat.motivos.length > 0);
  const rotuloDescricao = !cat || temLista ? "3. DESCRIÇÃO · OPCIONAL" : descricaoObrigatoria(cat.id) ? "2. O QUE ACONTECEU? · OBRIGATÓRIO" : "2. DESCRIÇÃO · OPCIONAL";

  return (
    <div className="flex flex-col gap-4 tablet:gap-[18px]">
      <section aria-labelledby={`${id}-cat`} className="flex flex-col gap-2.5">
        <Passo id={`${id}-cat`}>1. POR QUE PAROU?</Passo>
        <div className="grid grid-cols-2 gap-2.5 tablet:grid-cols-4 posto:grid-cols-7">
          {categorias.map((c) => {
            const marcada = c.id === valor.categoriaId;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={marcada}
                onClick={() => aoMudar({ ...valor, categoriaId: c.id, motivoId: null })}
                className={clsx(
                  "flex min-h-[64px] min-w-0 items-center justify-start gap-2.5 rounded-16 border-2 px-3 py-2 text-left text-16 font-bold leading-tight",
                  "tablet:min-h-[96px] tablet:flex-col tablet:justify-center tablet:gap-2 tablet:px-1.5 tablet:py-2.5 tablet:text-center tablet:text-17",
                  marcada
                    ? "border-atencao-claro bg-atencao text-atencao-sobre"
                    : "border-atencao-azulejo-borda bg-atencao-azulejo text-atencao-claro-2",
                  FOCO,
                  EFEITO_TOQUE,
                )}
              >
                <Icone nome={iconeDa(c)} tamanho={24} className="flex-none tablet:h-[30px] tablet:w-[30px]" />
                <span className="min-w-0">{c.nome}</span>
              </button>
            );
          })}
        </div>
      </section>

      {cat && temLista && (
        <section aria-labelledby={`${id}-mot`} className="flex flex-col gap-2.5">
          <Passo id={`${id}-mot`}>{`2. ${cat.pergunta ?? "QUAL MOTIVO?"}`}</Passo>
          <div className="grid grid-cols-1 gap-2.5 tablet:grid-cols-2 posto:grid-cols-4">
            {cat.motivos.map((m) => {
              const marcado = m.id === valor.motivoId;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={marcado}
                  onClick={() => aoMudar({ ...valor, motivoId: m.id })}
                  className={clsx(
                    "min-h-[56px] min-w-0 rounded-14 border-2 px-3 py-2 text-left text-17 font-bold leading-tight",
                    "tablet:min-h-[60px] tablet:text-center tablet:text-18",
                    marcado
                      ? "border-atencao-claro bg-atencao-azulejo-sel text-texto shadow-[inset_0_0_0_1px_theme(colors.atencao.claro)]"
                      : "border-atencao-azulejo-borda bg-atencao-azulejo text-atencao-claro-2",
                    FOCO,
                    EFEITO_TOQUE,
                  )}
                >
                  {m.nome}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-2.5">
        <label htmlFor={`${id}-desc`} className="text-15 font-bold tracking-[.08em] text-atencao-claro">
          {rotuloDescricao}
        </label>
        <textarea
          id={`${id}-desc`}
          rows={2}
          maxLength={500}
          required={Boolean(cat && descricaoObrigatoria(cat.id))}
          value={valor.descricao}
          onChange={(ev) => aoMudar({ ...valor, descricao: ev.target.value })}
          placeholder={exemplo}
          className={clsx(
            "min-h-[72px] w-full resize-y rounded-14 border-2 border-atencao-azulejo-borda bg-fundo px-3.5 py-3 text-18 leading-snug text-texto",
            "placeholder:text-texto-apoio focus:border-atencao-claro focus:outline focus:outline-[3px] focus:outline-offset-2 focus:outline-atencao-claro",
          )}
        />
      </section>
    </div>
  );
}
