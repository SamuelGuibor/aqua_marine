import { unstable_rethrow } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { paginaAcessoAoSetor } from "@/lib/auth/acesso";
import type { SituacaoSetor } from "@/lib/consultas/agora";
import { estadoDoSetorDaRequisicao } from "@/lib/consultas/setor";
import { ROTA_SETOR, type SetorId } from "@/lib/dominio/tablets";

import { EsqueletoCabecalhoOperador } from "./CabecalhoOperador";
import { CabecalhoOperadorAoVivo } from "./CabecalhoOperadorAoVivo";
import { MioloOperador } from "./CascaOperador";
import { ProvedorModoSetor } from "./ModoSetor";

// Tela de setor (SCRUM-45): a casca que Injetora, Montagem e Teste & Embalagem usam. O shell estático é a
// casca com o esqueleto da barra; atrás do <Suspense> ficam o vínculo, a sessão e o estado do setor
// (com cacheComponents nada disso entra no shell). Tablet de outro setor é levado para o dele; sem tablet e
// sem sessão, /entrar. O miolo recebe o setor e o modo só leitura pelo contexto (`useModoSetor`).

export type TelaDoSetorProps = {
  setor: SetorId;
  sufixo?: string;
  /** O miolo do setor; sem ele, "Em construção". */
  children?: ReactNode;
};

export function TelaDoSetor({ setor, sufixo, children }: TelaDoSetorProps) {
  return (
    <div className="casca-cabe casca-operador bg-fundo text-texto">
      <Suspense
        fallback={
          <>
            <EsqueletoCabecalhoOperador setor={setor} sufixo={sufixo} />
            <main className="casca-cabe-miolo" />
          </>
        }
      >
        <ConteudoDoSetor setor={setor} sufixo={sufixo}>
          {children}
        </ConteudoDoSetor>
      </Suspense>
    </div>
  );
}

async function situacaoAgora(setor: SetorId): Promise<SituacaoSetor> {
  try {
    return (await estadoDoSetorDaRequisicao(setor)).situacao;
  } catch (erro) {
    unstable_rethrow(erro);
    // Sem leitura agora: a pílula começa em "Sem produção hoje" e o polling corrige na próxima consulta.
    console.error("Tela do setor: falha ao ler o estado", erro);
    return "sem_producao";
  }
}

async function ConteudoDoSetor({ setor, sufixo, children }: TelaDoSetorProps) {
  const { modo } = await paginaAcessoAoSetor(setor);
  const somenteLeitura = modo === "leitura";
  const situacaoInicial = await situacaoAgora(setor);
  return (
    <ProvedorModoSetor valor={{ setor, somenteLeitura }}>
      <CabecalhoOperadorAoVivo
        setor={setor}
        sufixo={sufixo}
        situacaoInicial={situacaoInicial}
        somenteLeitura={somenteLeitura}
        hrefHistorico={`${ROTA_SETOR[setor]}/historico`}
      />
      <MioloOperador somenteLeitura={somenteLeitura}>{children}</MioloOperador>
    </ProvedorModoSetor>
  );
}
