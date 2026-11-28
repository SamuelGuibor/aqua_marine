"use client";

import { CampoTexto, type CampoTextoProps } from "./CampoTexto";

// Busca: lupa à esquerda, type="search". Rótulo só para leitor de tela por padrão.
// Largura pela tela: className="w-full tablet:w-[260px]". Altura: "toque" (RH, 44) ou 56/58 (Histórico).

export type CampoBuscaProps = Omit<CampoTextoProps, "type" | "icone" | "rotulo"> & {
  rotulo: string;
};

export function CampoBusca({
  rotulo,
  rotuloOculto = true,
  altura = "toque",
  inputMode = "search",
  enterKeyHint = "search",
  ...campo
}: CampoBuscaProps) {
  return (
    <CampoTexto
      {...campo}
      type="search"
      icone="busca"
      rotulo={rotulo}
      rotuloOculto={rotuloOculto}
      altura={altura}
      inputMode={inputMode}
      enterKeyHint={enterKeyHint}
      placeholder={campo.placeholder ?? rotulo}
    />
  );
}
