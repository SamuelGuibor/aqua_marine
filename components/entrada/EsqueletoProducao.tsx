import { NOME_SETOR } from "@/components/base";
import type { SetorId } from "@/lib/dominio/tablets";

import { CaixaDaLinha, RotuloDaLista } from "./ListaProducao";

// Enquanto a produção de hoje carrega (fallback do <Suspense> da Área): as três linhas com o
// mesmo tamanho das de verdade, com o número e a barra em bloco pulsando.

const ORDEM: readonly SetorId[] = ["inj", "mon", "tes"];

export function EsqueletoProducao() {
  return (
    <div role="status" aria-label="Carregando a produção de hoje" className="flex flex-1 flex-col justify-end gap-2.5">
      <RotuloDaLista>PRODUÇÃO DE HOJE</RotuloDaLista>
      {ORDEM.map((setor) => (
        <CaixaDaLinha
          key={setor}
          setor={setor}
          nome={NOME_SETOR[setor]}
          barra={<span aria-hidden="true" className="block h-1.5 w-full animate-pulse rounded-full bg-fundo-trilho" />}
        >
          <span
            aria-hidden="true"
            className="block h-[27px] w-40 animate-pulse rounded-6 bg-azulejo-botao tablet:h-8 tablet:w-48"
          />
        </CaixaDaLinha>
      ))}
    </div>
  );
}
