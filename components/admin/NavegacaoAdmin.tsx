"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { EFEITO_TOQUE } from "@/components/base/estilos";
import { Logo } from "@/components/Logo";

// Barra do Admin (SCRUM-41/43): logo + pílula "Admin" (vai para a Área), "Ir para o RH" e as abas.
// Linha de cima 68 px; no celular "Ir para o RH" desce de linha e as abas rolam na horizontal.
// A aba ativa vem do caminho; a galeria, que não tem o caminho do Admin, passa `abaAtiva`.

export type AbaAdmin = "tablets" | "usuarios" | "registro";

type Aba = { chave: AbaAdmin | "botoes"; texto: string; href?: string };

const ABAS: readonly Aba[] = [
  { chave: "tablets", texto: "Tablets", href: "/admin/tablets" },
  // Fase 3 (SCRUM-89): só o rótulo, sem rota.
  { chave: "botoes", texto: "Botões ESP32 · fase 3" },
  { chave: "usuarios", texto: "Usuários", href: "/admin/usuarios" },
  { chave: "registro", texto: "Registro de ações", href: "/admin/registro-de-acoes" },
];

export function NavegacaoAdmin({ abaAtiva }: { abaAtiva?: AbaAdmin }) {
  const caminho = usePathname();
  const ativa =
    abaAtiva ?? ABAS.find((aba) => aba.href && (caminho === aba.href || caminho.startsWith(`${aba.href}/`)))?.chave;

  // No celular as abas rolam de lado: a ativa entra à vista (Registro de ações é a última).
  const abas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const caixa = abas.current;
    const atual = caixa?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!caixa || !atual) return;
    const passa = atual.getBoundingClientRect().right - caixa.getBoundingClientRect().right;
    if (passa > 0) caixa.scrollLeft += passa;
  }, [ativa]);

  return (
    <nav aria-label="Admin" className="border-b border-borda-nav bg-nav px-4 tablet:px-5">
      <div className="mx-auto w-full max-w-[1360px]">
        <div className="flex min-h-[68px] flex-wrap items-center justify-between gap-x-6 gap-y-2.5 py-2.5">
          <Link
            href="/area"
            className="inline-flex min-h-[48px] flex-wrap items-center gap-x-4 gap-y-2.5 rounded-10 text-texto no-underline"
          >
            <Logo tamanho={30} />
            <span className="whitespace-nowrap rounded-full border border-borda-acao bg-cartao-selecionado px-3 py-[5px] text-14 font-bold tracking-[.04em] text-acao-claro-2">
              Admin
            </span>
          </Link>
          <Link
            href="/rh/agora"
            className={clsx(
              "inline-flex min-h-[48px] items-center rounded-10 border border-borda-controle px-4 text-16 font-semibold text-texto no-underline",
              EFEITO_TOQUE,
            )}
          >
            Ir para o RH
          </Link>
        </div>

        <div ref={abas} className="-mx-3.5 flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {ABAS.map((aba) => {
            const classes = clsx(
              "inline-flex min-h-[48px] shrink-0 items-center whitespace-nowrap border-b-[3px] px-3.5 text-16 no-underline",
              aba.chave === ativa
                ? "border-acao-selecao font-bold text-texto-branco"
                : "border-transparent font-semibold",
            );
            if (!aba.href) {
              return (
                <span key={aba.chave} aria-disabled="true" className={clsx(classes, "text-texto-desabilitado")}>
                  {aba.texto}
                </span>
              );
            }
            return (
              <Link
                key={aba.chave}
                href={aba.href}
                aria-current={aba.chave === ativa ? "page" : undefined}
                className={clsx(classes, aba.chave !== ativa && "text-texto-apoio hover:text-texto")}
              >
                {aba.texto}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
