"use client";

import clsx from "clsx";
import { useState } from "react";

import { COR_DO_TOM, type Tom } from "./pecas";

// Detalhe do dia da Injetora (SCRUM-63): 8 quadros do dia inteiro (4 × 2; 2 × 4 no celular), o segmentado
// `Por medida` (Todas + as medidas que o dia produziu, 44 px) e um cartão por medida. O segmentado é do dia e
// independe do filtro `MEDIDA` do topo (decisão do card).

export type QuadroDoDia = { rotulo: string; valor: string; tom: Tom };
export type MedidaDoDia = { medida: number; nome: string; linha: string; boas: string };

export function DetalheInjetora({ quadros, porMedida }: { quadros: QuadroDoDia[]; porMedida: MedidaDoDia[] }) {
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const opcoes: { valor: number | null; texto: string }[] = [
    { valor: null, texto: "Todas" },
    ...porMedida.map((p) => ({ valor: p.medida, texto: `${p.medida} m` })),
  ];
  const cartoes = escolhida === null ? porMedida : porMedida.filter((p) => p.medida === escolhida);
  return (
    <>
      <div className="grid grid-cols-2 gap-2 tablet:grid-cols-4">
        {quadros.map((q) => (
          <div key={q.rotulo} className="flex min-w-0 flex-col gap-0.5 rounded-12 border border-fundo-trilho bg-fundo px-3 py-2.5">
            <span className="text-14 text-texto-apoio">{q.rotulo}</span>
            <span className={clsx("text-20 font-bold", COR_DO_TOM[q.tom])}>{q.valor}</span>
          </div>
        ))}
      </div>
      {porMedida.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-15 font-bold">Por medida</span>
            <div role="group" aria-label="Medida do dia" className="flex gap-1 rounded-10 border border-fundo-trilho bg-fundo p-[3px]">
              {opcoes.map((o) => {
                const ativa = o.valor === escolhida;
                return (
                  <button
                    key={o.texto}
                    type="button"
                    data-alvo="medida-do-dia"
                    aria-pressed={ativa}
                    onClick={() => setEscolhida(o.valor)}
                    className={clsx(
                      "h-11 rounded-8 px-4 text-15 font-bold",
                      ativa ? "bg-azulejo-botao text-texto-branco" : "text-texto-2 hover:bg-azulejo-botao",
                    )}
                  >
                    {o.texto}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 tablet:grid-cols-2">
            {cartoes.map((p) => (
              <div key={p.medida} className="flex items-center justify-between gap-3 rounded-12 border border-borda-acao bg-fundo px-3.5 py-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-15 font-bold text-acao-claro-2">{p.nome}</span>
                  <span className="text-14 text-texto-apoio">{p.linha}</span>
                </div>
                <span className="shrink-0 font-cond text-34 font-extrabold leading-none text-boa-claro">{p.boas}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
