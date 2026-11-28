"use client";

import clsx from "clsx";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Botao, Icone, Pilulas, type OpcaoPilula } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { gravarParametros, useSobreposicaoNaUrl } from "@/hooks/useParametroUrl";
import { contarFiltros, lerLista, textoDaLista } from "@/lib/url/parametros";

import { Sobreposicao } from "./Sobreposicao";

// Filtros na URL (SCRUM-27). Os mesmos grupos aparecem de dois jeitos, numa marcação só:
// - PC e tablet: `BarraFiltros`, à vista numa linha (no tablet em pé a linha rola de lado), e "Mais filtros"
//   numa caixa flutuante de 420;
// - celular: botão "Filtros" de 48 com selo de contagem, que abre a `FolhaFiltros` (folha de baixo).
// Cada toque aplica o filtro na hora (troca o parâmetro no lugar, sem entrada no histórico).
// Usa useSearchParams: precisa de <Suspense> em volta.

export type GrupoFiltro = {
  /** Parâmetro da URL (ex.: "setor"). */
  chave: string;
  titulo: string;
  opcoes: readonly OpcaoPilula[];
  /** Escolha múltipla (`?setor=inj,mon`). Padrão: única; tocar de novo na escolhida tira o filtro. */
  multipla?: boolean;
};

function useValores(grupos: readonly GrupoFiltro[]) {
  const busca = useSearchParams();
  const valores = (g: GrupoFiltro) => lerLista(busca, g.chave);
  const aplicar = (g: GrupoFiltro, novos: readonly string[]) => gravarParametros({ [g.chave]: textoDaLista(novos) });
  const ativos = contarFiltros(busca, grupos.map((g) => g.chave));
  return { valores, aplicar, ativos };
}

function GrupoDePilulas({
  grupo,
  valores,
  aplicar,
  altura,
  semQuebra,
}: {
  grupo: GrupoFiltro;
  valores: string[];
  aplicar: (novos: readonly string[]) => void;
  altura: 44 | 48 | "toque";
  semQuebra?: boolean;
}) {
  const classe = semQuebra ? "flex-nowrap" : undefined;
  return grupo.multipla ? (
    <Pilulas rotulo={grupo.titulo} multipla opcoes={grupo.opcoes} valores={valores} aoMudar={aplicar} altura={altura} className={classe} />
  ) : (
    <Pilulas
      rotulo={grupo.titulo}
      opcoes={grupo.opcoes}
      valor={valores[0] ?? null}
      aoMudar={(v) => aplicar(valores[0] === v ? [] : [v])}
      altura={altura}
      className={classe}
    />
  );
}

export type FolhaFiltrosProps = {
  grupos: readonly GrupoFiltro[];
  /** Nome da tela, para o título da folha ("Filtros"). */
  titulo?: string;
  /** Parâmetro que abre a folha (padrão `filtros`). */
  parametro?: string;
};

/** Botão "Filtros" (só no celular) e a folha de baixo com todos os grupos. */
export function FolhaFiltros({ grupos, titulo = "Filtros", parametro = "filtros" }: FolhaFiltrosProps) {
  const { valores, aplicar, ativos } = useValores(grupos);
  const folha = useSobreposicaoNaUrl(parametro, "1");

  return (
    <>
      <button
        type="button"
        onClick={() => folha.abrir()}
        aria-label={ativos ? `Filtros, ${ativos} ativos` : "Filtros"}
        className={clsx(
          "inline-flex h-[48px] items-center gap-2 rounded-12 border border-borda-controle bg-cartao px-4 text-16 font-semibold text-texto tablet:hidden",
          EFEITO_TOQUE,
        )}
      >
        <Icone nome="filtro" tamanho={20} />
        Filtros
        {ativos > 0 && (
          <span
            aria-hidden="true"
            className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-acao px-1.5 text-14 font-bold leading-6 text-texto-branco"
          >
            {ativos}
          </span>
        )}
      </button>
      <Sobreposicao
        aberta={folha.aberta}
        aoFechar={folha.fechar}
        titulo={titulo}
        forma="folha"
        largura={480}
        rodape={
          <Botao variante="primario" altura={52} onClick={folha.fechar}>
            Ver resultado
          </Botao>
        }
        classeCorpo="flex flex-col gap-5"
      >
        {grupos.map((g) => (
          <section key={g.chave} className="flex flex-col gap-2.5">
            <h3 className="text-14 font-bold uppercase tracking-[.06em] text-texto-apoio">{g.titulo}</h3>
            <GrupoDePilulas grupo={g} valores={valores(g)} aplicar={(n) => aplicar(g, n)} altura={48} />
          </section>
        ))}
      </Sobreposicao>
    </>
  );
}

export type BarraFiltrosProps = {
  grupos: readonly GrupoFiltro[];
  /** Grupos que ficam em "Mais filtros" (caixa flutuante de 420 no PC e no tablet). */
  mais?: readonly GrupoFiltro[];
  className?: string;
};

/** Os grupos à vista (do tablet para cima) e, no celular, o botão que abre a folha com todos eles. */
export function BarraFiltros({ grupos, mais = [], className }: BarraFiltrosProps) {
  const todos = [...grupos, ...mais];
  const { valores, aplicar } = useValores(todos);
  const { ativos: ativosMais } = useValores(mais);
  const [maisAberto, setMaisAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  // A caixa de "Mais filtros" fecha com Esc e tocando fora.
  useEffect(() => {
    if (!maisAberto) return;
    const fora = (e: PointerEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setMaisAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMaisAberto(false);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [maisAberto]);

  return (
    <div className={clsx("min-w-0", className)}>
      <FolhaFiltros grupos={todos} />
      <div className="hidden min-w-0 items-center gap-4 overflow-x-auto tablet:flex pc:overflow-visible">
        {grupos.map((g) => (
          <div key={g.chave} className="flex flex-none items-center gap-2.5">
            <span className="text-14 font-bold uppercase tracking-[.06em] text-texto-apoio">{g.titulo}</span>
            <GrupoDePilulas grupo={g} valores={valores(g)} aplicar={(n) => aplicar(g, n)} altura="toque" semQuebra />
          </div>
        ))}
        {mais.length > 0 && (
          <div ref={caixa} className="relative flex-none">
            <Botao
              variante="contorno"
              icone="filtro"
              aria-expanded={maisAberto}
              onClick={() => setMaisAberto((a) => !a)}
            >
              Mais filtros{ativosMais > 0 ? ` · ${ativosMais}` : ""}
            </Botao>
            {maisAberto && (
              <div
                role="group"
                aria-label="Mais filtros"
                className="absolute right-0 top-[calc(100%+8px)] z-20 flex w-[420px] max-w-[calc(100vw-48px)] flex-col gap-4 rounded-14 border border-borda-controle bg-cartao p-4 shadow-[0_16px_40px_rgba(0,0,0,.5)]"
              >
                {mais.map((g) => (
                  <section key={g.chave} className="flex flex-col gap-2">
                    <h3 className="text-14 font-bold uppercase tracking-[.06em] text-texto-apoio">{g.titulo}</h3>
                    <GrupoDePilulas grupo={g} valores={valores(g)} aplicar={(n) => aplicar(g, n)} altura="toque" />
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
