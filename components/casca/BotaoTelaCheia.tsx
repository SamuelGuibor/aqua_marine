"use client";

import { useEffect, useState } from "react";

import { Botao } from "@/components/base/Botao";

// "Tela cheia" da barra do setor (Injetora, Montagem e Teste & Embalagem): no iPad o navegador sai da tela cheia
// quando o operador puxa a borda ou troca de app; o botão, no canto superior direito, coloca de volta.
// Some enquanto a tela está cheia e quando o navegador não sabe entrar em tela cheia (ou o app já roda instalado,
// sem barra do navegador).

type DocumentoComPrefixo = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
};
type ElementoComPrefixo = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

function estaCheia(): boolean {
  const d = document as DocumentoComPrefixo;
  return Boolean(d.fullscreenElement ?? d.webkitFullscreenElement);
}

function podeEncher(): boolean {
  const d = document as DocumentoComPrefixo;
  const raiz = document.documentElement as ElementoComPrefixo;
  const suporta = Boolean(d.fullscreenEnabled ?? d.webkitFullscreenEnabled) &&
    (typeof raiz.requestFullscreen === "function" || typeof raiz.webkitRequestFullscreen === "function");
  const instalado = window.matchMedia?.("(display-mode: fullscreen)").matches ?? false;
  return suporta && !instalado;
}

export async function entrarEmTelaCheia(): Promise<void> {
  const raiz = document.documentElement as ElementoComPrefixo;
  try {
    if (typeof raiz.requestFullscreen === "function") await raiz.requestFullscreen({ navigationUI: "hide" });
    else await raiz.webkitRequestFullscreen?.();
  } catch {
    // Recusado pelo navegador (sem gesto do usuário, política do aparelho): o botão continua à vista.
  }
}

export function BotaoTelaCheia({ className }: { className?: string }) {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const atualizar = () => setVisivel(podeEncher() && !estaCheia());
    atualizar();
    document.addEventListener("fullscreenchange", atualizar);
    document.addEventListener("webkitfullscreenchange", atualizar);
    return () => {
      document.removeEventListener("fullscreenchange", atualizar);
      document.removeEventListener("webkitfullscreenchange", atualizar);
    };
  }, []);

  if (!visivel) return null;
  return (
    <Botao
      variante="secundario"
      altura={48}
      icone="telaCheia"
      soIcone
      aria-label="Colocar em tela cheia"
      title="Tela cheia"
      onClick={() => void entrarEmTelaCheia()}
      className={className}
    />
  );
}
