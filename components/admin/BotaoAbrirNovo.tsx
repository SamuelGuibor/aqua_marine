"use client";

import { Botao } from "@/components/base";

import { rolarAtePainel, trocarParametros } from "./navegacao-url";

// "+ Novo tablet" / "+ Novo usuário": põe ?novo=1 na URL (o painel lê e abre o formulário) e,
// no tablet em pé e no celular, rola até o painel. 52 px; no celular, largura total.

export function BotaoAbrirNovo({ children, className }: { children: string; className?: string }) {
  return (
    <Botao
      altura={52}
      texto={17}
      className={className ?? "w-full px-[22px] tablet:w-auto"}
      onClick={() => {
        trocarParametros({ novo: "1", editar: null });
        rolarAtePainel();
      }}
    >
      {children}
    </Botao>
  );
}
