"use client";

import clsx from "clsx";
import { type ReactNode, useEffect, useState } from "react";

import { Icone, NOME_SETOR } from "@/components/base";
import { BarraProgresso } from "@/components/graficos/BarraProgresso";
import type { SetorId } from "@/lib/dominio/tablets";
import { formatarNumero } from "@/lib/formatar";

import { type LinhaDaArea, type ResumoDaArea, rotuloDaLista, textoDaSituacao } from "./producao";

// Lista "PRODUÇÃO DE HOJE" do cartão Fábrica (SCRUM-40): uma linha por setor, na ordem das telas.
// Client Component só pelos minutos da "parada sem motivo", que andam no aparelho.

const ORDEM: readonly SetorId[] = ["inj", "mon", "tes"];

const COR: Record<SetorId, string> = {
  inj: "bg-setor-inj",
  mon: "bg-setor-mon",
  tes: "bg-setor-tes",
};

/** Rótulo em caixa alta da lista (também no esqueleto). */
export function RotuloDaLista({ children }: { children: string }) {
  return <span className="text-14 font-bold leading-tight tracking-[.08em] text-texto-apoio">{children}</span>;
}

/** Caixa de uma linha de setor; o esqueleto usa a mesma, com o mesmo tamanho. */
export function CaixaDaLinha({ setor, nome, children, barra }: {
  setor: SetorId;
  nome: string;
  children: ReactNode;
  barra: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5 rounded-14 border border-fundo-trilho bg-fundo px-3.5 py-3 tablet:px-[18px] tablet:py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="inline-flex min-w-0 items-center gap-2.5 text-17 font-semibold leading-tight tablet:text-19">
          <i aria-hidden="true" className={clsx("h-3 w-3 shrink-0 rounded-3", COR[setor])} />
          {nome}
        </span>
        {children}
      </div>
      {barra}
    </div>
  );
}

/** "Agora" que anda a cada 15 s depois de montar; antes disso (e na galeria), a hora do resumo. */
function useAgora(base: string | undefined, congelado: boolean): number {
  const [agora, setAgora] = useState<number | null>(null);
  useEffect(() => {
    if (congelado) return;
    const atualizar = () => setAgora(Date.now());
    const primeira = setTimeout(atualizar, 0);
    const passo = setInterval(atualizar, 15_000);
    return () => {
      clearTimeout(primeira);
      clearInterval(passo);
    };
  }, [congelado]);
  return agora ?? (base ? Date.parse(base) : 0);
}

export type ListaProducaoProps = {
  /** `null`: a leitura falhou e ainda não há número nenhum (as linhas mostram "—"). */
  resumo: ResumoDaArea | null;
  /** A última leitura falhou: mostra "Não foi possível atualizar" (com os últimos números, se houver). */
  falhou?: boolean;
  /** Galeria: os minutos da parada não andam (ficam na hora do resumo). */
  congelado?: boolean;
};

export function ListaProducao({ resumo, falhou = false, congelado = false }: ListaProducaoProps) {
  const agora = useAgora(resumo?.atualizadoEm, congelado);
  const porSetor = new Map(resumo?.setores.map((s) => [s.setorId, s]));

  return (
    <div className="flex flex-1 flex-col justify-end gap-2.5">
      <RotuloDaLista>{rotuloDaLista(resumo?.setores ?? null)}</RotuloDaLista>
      {ORDEM.map((setor) => {
        const linha = porSetor.get(setor);
        return linha ? (
          <LinhaSetor key={setor} linha={linha} agora={agora} />
        ) : (
          <CaixaDaLinha
            key={setor}
            setor={setor}
            nome={NOME_SETOR[setor]}
            barra={<BarraProgresso pct={null} altura={6} rotulo={`${NOME_SETOR[setor]}: sem leitura`} />}
          >
            <span className="font-cond text-22 font-bold leading-tight text-texto-branco tablet:text-26">—</span>
          </CaixaDaLinha>
        );
      })}
      {falhou && (
        <p role="status" className="flex items-center gap-2 text-15 font-semibold leading-tight text-atencao-claro">
          <Icone nome="alerta" tamanho={18} />
          Não foi possível atualizar
        </p>
      )}
    </div>
  );
}

function LinhaSetor({ linha, agora }: { linha: LinhaDaArea; agora: number }) {
  const { texto, atencao } = textoDaSituacao(linha, agora);
  const valor = formatarNumero(linha.valor);
  const meta = formatarNumero(linha.meta);
  return (
    <CaixaDaLinha
      setor={linha.setorId}
      nome={linha.nome}
      barra={
        <BarraProgresso
          pct={linha.pctBarra}
          altura={6}
          cor={COR[linha.setorId]}
          rotulo={`${linha.nome}: ${valor} de ${meta}`}
        />
      }
    >
      <span
        title={`${valor} / ${meta} · ${texto}`}
        className={clsx(
          "max-w-full truncate text-15 leading-tight tablet:text-17",
          atencao ? "text-atencao-claro" : "text-texto-3",
        )}
      >
        <b className="font-cond text-22 font-bold text-texto-branco tablet:text-26">{valor}</b> / {meta} · {texto}
      </span>
    </CaixaDaLinha>
  );
}
