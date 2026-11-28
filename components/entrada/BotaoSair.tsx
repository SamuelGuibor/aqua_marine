"use client";

import { useFormStatus } from "react-dom";

import { Botao } from "@/components/base";

// "Sair" do cabeçalho da Área: botão de envio do <form action={sair}>. Enquanto sai, fica
// desabilitado (dois toques = uma saída). Sem `acao` (galeria) é só um botão.

const CLASSES = "tablet:min-h-[48px] tablet:px-5 tablet:text-17";

function Enviar() {
  const { pending } = useFormStatus();
  return (
    <Botao type="submit" variante="secundario" altura={44} texto={16} carregando={pending} data-alvo="sair" className={CLASSES}>
      Sair
    </Botao>
  );
}

export function BotaoSair({ acao }: { acao?: () => Promise<void> }) {
  if (!acao) {
    return (
      <Botao variante="secundario" altura={44} texto={16} data-alvo="sair" className={CLASSES}>
        Sair
      </Botao>
    );
  }
  return (
    <form action={acao}>
      <Enviar />
    </form>
  );
}
