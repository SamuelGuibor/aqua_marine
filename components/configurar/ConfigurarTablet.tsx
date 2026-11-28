"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { CartaoVinculado } from "./CartaoVinculado";
import { FormularioVinculo } from "./FormularioVinculo";
import type { InicioDoCartao, InicioDoFormulario, SuporteDoAparelho, VinculoDoAparelho } from "./tipos";

// Miolo do Configurar tablet (SCRUM-42): formulário ou cartão vinculado. Aparelho já vinculado
// abre no cartão; vincular troca para o cartão com o retorno da rota; "Usar outro ID" volta ao
// formulário vazio. O cartão marca a página com data-vinculado (a vista esconde os passos).

export type ConfigurarTabletProps = {
  /** O vínculo deste aparelho, lido no servidor; nulo = não vinculado. */
  vinculo: VinculoDoAparelho | null;
  inicioFormulario?: InicioDoFormulario;
  inicioCartao?: InicioDoCartao;
  suporte?: SuporteDoAparelho;
};

export function ConfigurarTablet({ vinculo: lido, inicioFormulario, inicioCartao, suporte }: ConfigurarTabletProps) {
  const router = useRouter();
  const [vinculo, setVinculo] = useState(lido);
  // Depois de uma troca feita aqui, o foco vai para o que apareceu.
  const [trocou, setTrocou] = useState(false);

  if (vinculo) {
    return (
      <CartaoVinculado
        vinculo={vinculo}
        inicio={trocou ? undefined : inicioCartao}
        suporte={suporte}
        focar={trocou}
        aoDesvincular={() => {
          setTrocou(true);
          setVinculo(null);
          // Descarta o que o navegador guardou das outras telas (a Área mostra o vínculo).
          router.refresh();
        }}
      />
    );
  }
  return (
    <FormularioVinculo
      inicio={trocou ? undefined : inicioFormulario}
      focar={trocou}
      aoVincular={(novo) => {
        setTrocou(true);
        setVinculo(novo);
        router.refresh();
      }}
    />
  );
}
