"use client";

import { useEffect, useId, useRef, useState } from "react";

import { Botao, CaixaMarcar, Icone, RotuloSetor } from "@/components/base";
import {
  useManterAcordado,
  useManterAcordadoSuportado,
  usePreferenciaManterAcordado,
} from "@/hooks/useManterAcordado";
import {
  ATRIBUTO_SEM_TELA_CHEIA,
  entrarEmTelaCheia,
  usePreferenciaTelaCheia,
  useTelaCheia,
  useTelaCheiaSuportada,
} from "@/hooks/useTelaCheia";
import { ROTA_SETOR, type SetorId } from "@/lib/dominio/tablets";

import type { InicioDoCartao, SuporteDoAparelho, VinculoDoAparelho } from "./tipos";

// Cartão "Tablet vinculado" (SCRUM-42): dados do cadastro, preferências do aparelho, botão para o
// setor e "Usar outro ID" com confirmação no próprio cartão.

const ABRIR: Record<SetorId, string> = {
  inj: "Abrir a Injetora",
  mon: "Abrir a Montagem",
  tes: "Abrir o Teste & Embalagem",
};

const NAO_PERMITE = "Este navegador não permite";

const ERRO_DESVINCULAR = {
  sem_conexao: "Sem conexão. Para usar outro ID é preciso internet.",
  falha: "Não foi possível desfazer o vínculo agora. Tente de novo.",
} as const;

export type CartaoVinculadoProps = {
  vinculo: VinculoDoAparelho;
  inicio?: InicioDoCartao;
  suporte?: SuporteDoAparelho;
  /** Põe o foco no título ao aparecer (logo depois de vincular). */
  focar?: boolean;
  aoDesvincular: () => void;
};

export function CartaoVinculado({ vinculo, inicio, suporte, focar, aoDesvincular }: CartaoVinculadoProps) {
  const [manter, setManter] = usePreferenciaManterAcordado();
  const [cheia, setCheia] = usePreferenciaTelaCheia();
  const navegadorMantem = useManterAcordadoSuportado();
  const navegadorTelaCheia = useTelaCheiaSuportada();
  const podeManter = (suporte?.manterAcordado ?? true) && navegadorMantem;
  const podeTelaCheia = (suporte?.telaCheia ?? true) && navegadorTelaCheia;

  useManterAcordado(podeManter && manter);
  useTelaCheia(podeTelaCheia && cheia);

  const [confirmando, setConfirmando] = useState(inicio?.confirmando ?? false);
  const [desvinculando, setDesvinculando] = useState(false);
  const [erro, setErro] = useState<keyof typeof ERRO_DESVINCULAR | null>(null);

  const titulo = useRef<HTMLHeadingElement>(null);
  const botaoOutro = useRef<HTMLButtonElement>(null);
  const botaoCancelar = useRef<HTMLButtonElement>(null);
  const idAviso = useId();

  useEffect(() => {
    if (focar) titulo.current?.focus();
  }, [focar]);

  const rota = vinculo.setorId ? ROTA_SETOR[vinculo.setorId] : "/fabrica";
  const textoAbrir = vinculo.setorId ? ABRIR[vinculo.setorId] : "Abrir a fábrica";

  function abrirConfirmacao() {
    setErro(null);
    setConfirmando(true);
    requestAnimationFrame(() => botaoCancelar.current?.focus());
  }

  function cancelar() {
    setConfirmando(false);
    setErro(null);
    requestAnimationFrame(() => botaoOutro.current?.focus());
  }

  async function desvincular() {
    if (desvinculando) return;
    if (navigator.onLine === false) {
      setErro("sem_conexao");
      return;
    }
    setDesvinculando(true);
    setErro(null);
    try {
      const resposta = await fetch("/api/tablet/desvincular", { method: "POST", cache: "no-store" });
      // 401: o vínculo já não vale (o admin desvinculou ou gerou novo ID). O aparelho já está livre.
      if (resposta.ok || resposta.status === 401) {
        aoDesvincular();
        return;
      }
      setErro("falha");
    } catch {
      setErro("sem_conexao");
    }
    setDesvinculando(false);
  }

  return (
    <section
      data-vinculado=""
      aria-label="Tablet vinculado"
      className="mx-auto flex w-full max-w-[720px] flex-col gap-[18px] self-start rounded-20 border border-borda bg-cartao p-5 tablet:gap-[22px] tablet:p-8"
    >
      <div className="flex items-center gap-4">
        <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-boa text-boa-sobre">
          <Icone nome="check" tamanho={30} traco={3} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2
            ref={titulo}
            tabIndex={-1}
            className="font-cond text-26 font-extrabold leading-none outline-none tablet:text-32"
          >
            Tablet vinculado
          </h2>
          <p className="text-16 text-texto-3">Estes dados vêm do cadastro feito pelo administrador.</p>
        </div>
      </div>

      <dl className="flex flex-col border-t border-borda text-16 tablet:text-18">
        <div className="flex items-center justify-between gap-3 border-b border-fundo-trilho py-3.5">
          <dt className="shrink-0 text-texto-3">Nome</dt>
          <dd className="min-w-0 break-words text-right font-bold">{vinculo.nome}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 border-b border-fundo-trilho py-3.5">
          <dt className="shrink-0 text-texto-3">Setor</dt>
          <dd className="min-w-0 text-right font-bold">
            {vinculo.setorId ? (
              <RotuloSetor setor={vinculo.setorId} tamanho={16} quadrado={12} className="tablet:text-18" />
            ) : (
              (vinculo.setorNome ?? "TV da fábrica")
            )}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 border-b border-fundo-trilho py-3.5">
          <dt className="shrink-0 text-texto-3">ID</dt>
          <dd className="min-w-0 break-words text-right font-bold tracking-[.04em]">{vinculo.codigo}</dd>
        </div>
      </dl>

      {/* Tocar nas caixas não pede tela cheia (desmarcar "Tela cheia" não pode entrar nela antes). */}
      <div {...{ [ATRIBUTO_SEM_TELA_CHEIA]: "" }} className="grid gap-3 tablet:grid-cols-2">
        <CaixaMarcar
          rotulo="Manter a tela sempre ligada"
          checked={podeManter && manter}
          disabled={!podeManter}
          dica={podeManter ? undefined : NAO_PERMITE}
          onChange={(evento) => setManter(evento.target.checked)}
          className="min-h-[60px] justify-center rounded-12 border border-borda bg-fundo px-4 py-1"
        />
        <CaixaMarcar
          rotulo="Tela cheia"
          checked={podeTelaCheia && cheia}
          disabled={!podeTelaCheia}
          dica={podeTelaCheia ? undefined : NAO_PERMITE}
          onChange={(evento) => setCheia(evento.target.checked)}
          className="min-h-[60px] justify-center rounded-12 border border-borda bg-fundo px-4 py-1"
        />
      </div>

      <Botao
        href={rota}
        altura={60}
        texto={19}
        larguraTotal
        // A tela cheia precisa deste toque: é pedida antes de sair para o setor.
        onClick={() => {
          if (podeTelaCheia && cheia) entrarEmTelaCheia();
        }}
        className="tablet:min-h-[64px] tablet:text-20"
      >
        {textoAbrir}
      </Botao>

      {confirmando ? (
        <div
          role="group"
          aria-labelledby={idAviso}
          className="flex flex-col gap-3 rounded-12 border border-perda-borda bg-perda-fundo p-4 tablet:flex-row tablet:items-center"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p id={idAviso} className="text-16 font-semibold text-texto">
              Este tablet deixa de registrar até ser vinculado de novo.
            </p>
            {erro && (
              <p role="alert" className="text-15 font-semibold text-perda-claro">
                {ERRO_DESVINCULAR[erro]}
              </p>
            )}
          </div>
          <div className="flex shrink-0 gap-2.5">
            <Botao
              ref={botaoCancelar}
              variante="contorno"
              altura={48}
              texto={16}
              disabled={desvinculando}
              onClick={cancelar}
              className="flex-1 tablet:flex-none"
            >
              Cancelar
            </Botao>
            <Botao
              variante="perigo"
              altura={48}
              texto={16}
              carregando={desvinculando}
              onClick={desvincular}
              className="flex-1 tablet:flex-none"
            >
              {desvinculando ? "Desvinculando…" : "Usar outro ID"}
            </Botao>
          </div>
        </div>
      ) : (
        <Botao
          ref={botaoOutro}
          variante="texto"
          altura={48}
          texto={16}
          onClick={abrirConfirmacao}
          className="self-center !text-texto-3"
        >
          Usar outro ID
        </Botao>
      )}
    </section>
  );
}
