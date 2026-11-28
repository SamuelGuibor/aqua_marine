import { Esqueleto } from "@/components/base";

import { SecaoAdmin } from "./CascaAdmin";

// Enquanto a lista e o painel chegam do servidor: blocos do mesmo tamanho, sem pular a tela.

export function EsqueletoAdmin({ rotulo }: { rotulo: string }) {
  return (
    <SecaoAdmin
      lista={<Esqueleto forma="cartao" quantas={2} rotulo={rotulo} className="h-[220px]" />}
      painel={<Esqueleto forma="cartao" rotulo={rotulo} className="h-[420px]" />}
    />
  );
}
