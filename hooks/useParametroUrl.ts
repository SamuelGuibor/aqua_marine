"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

import { comParametros } from "@/lib/url/parametros";

// Ler e gravar filtro, detalhe e painel na URL (SCRUM-27), sem ir ao servidor: o pushState/replaceState
// do navegador é integrado ao roteador do Next e quem lê useSearchParams redesenha na hora.
// useSearchParams exige <Suspense> em volta de quem usa (cacheComponents).

export type ModoHistorico = "push" | "replace";

/** Troca parâmetros da URL atual. `push` cria uma entrada no histórico (o "voltar" desfaz). */
export function gravarParametros(
  mudancas: Readonly<Record<string, string | null>>,
  modo: ModoHistorico = "replace",
  marca?: string,
) {
  const busca = comParametros(window.location.search, mudancas);
  const url = `${window.location.pathname}${busca}${window.location.hash}`;
  // O Next copia o estado interno dele para dentro deste objeto; a marca fica junto.
  // Trocar no lugar (filtro) mantém a marca da entrada atual, para o "voltar" seguir fechando o painel.
  const manter = modo === "replace" ? marcaDoHistorico() : null;
  const estado = marca ? { [MARCA]: marca } : manter ? { [MARCA]: manter } : null;
  if (modo === "push") window.history.pushState(estado, "", url);
  else window.history.replaceState(estado, "", url);
}

const MARCA = "__sobreposicao";

/** Qual sobreposição abriu a entrada atual do histórico (null: a página já chegou assim). */
function marcaDoHistorico(): string | null {
  const estado = window.history.state as Record<string, unknown> | null;
  const m = estado?.[MARCA];
  return typeof m === "string" ? m : null;
}

/** Um parâmetro da URL e a função que o grava (filtro: troca no lugar, sem entrada no histórico). */
export function useParametroUrl(chave: string): [string | null, (valor: string | null, modo?: ModoHistorico) => void] {
  const busca = useSearchParams();
  const valor = busca.get(chave);
  const definir = useCallback(
    (novo: string | null, modo: ModoHistorico = "replace") => gravarParametros({ [chave]: novo }, modo),
    [chave],
  );
  return [valor, definir];
}

/**
 * Sobreposição aberta por parâmetro (`?painel=metas`, `?op=…`). Abrir cria uma entrada no histórico,
 * então o "voltar" do navegador ou do celular fecha em vez de sair da tela. Fechar pelo "X" volta
 * essa entrada; se a página já abriu com o parâmetro (link copiado, recarga), só tira o parâmetro.
 *
 * `valor` omitido: aberta com qualquer valor (ex.: `?registro=<id>`), e `abrir(v)` grava o valor.
 */
export function useSobreposicaoNaUrl(chave: string, valor?: string) {
  const [atual] = useParametroUrl(chave);
  const aberta = valor === undefined ? atual !== null : atual === valor;

  const abrir = useCallback((v?: string) => abrirSobreposicaoNaUrl(chave, v ?? valor ?? "1"), [chave, valor]);

  const fechar = useCallback(() => fecharSobreposicaoNaUrl(chave), [chave]);

  return { aberta, valor: atual, abrir, fechar };
}

/**
 * O `abrir` do `useSobreposicaoNaUrl`, sem hook (para quem não lê a URL, como a barra do RH, SCRUM-66): grava
 * `?chave=valor` com uma entrada no histórico; trocar de valor com ela já aberta não empilha outra.
 */
export function abrirSobreposicaoNaUrl(chave: string, valor: string) {
  const busca = new URLSearchParams(window.location.search);
  if (busca.get(chave) === valor) return;
  // Trocar de um detalhe para outro (outro registro) não empilha mais uma entrada.
  const jaAberta = busca.get(chave) !== null && marcaDoHistorico() === chave;
  gravarParametros({ [chave]: valor }, jaAberta ? "replace" : "push", jaAberta ? undefined : chave);
}

/** O `fechar` do `useSobreposicaoNaUrl`, sem hook. */
export function fecharSobreposicaoNaUrl(chave: string) {
  if (new URLSearchParams(window.location.search).get(chave) === null) return;
  // Entrada criada pelo abrir desta página: voltar fecha e deixa o histórico como estava.
  if (marcaDoHistorico() === chave) window.history.back();
  else gravarParametros({ [chave]: null }, "replace");
}
