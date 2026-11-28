"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import { EstadoVazio } from "@/components/base";
import { TabelaCartoes } from "@/components/dados/TabelaCartoes";

import { CaixaPainel, SecaoAdmin } from "./CascaAdmin";
import { rolarAtePainel, trocarParametros } from "./navegacao-url";

// Admin › Registro de ações (SCRUM-43): lista só de leitura e o detalhe com o "antes" e o "depois".
// A ação aberta fica na URL (?acao=<id>), trocada sem ir ao servidor; filtros e "Carregar mais"
// são links (a lista muda no servidor). Tudo chega em texto pronto (português, fuso da fábrica).

export type CampoDoRegistro = { campo: string; nome: string; valor: string };

export type AcaoRegistrada = {
  id: string;
  /** "Hoje, 09:49". */
  quando: string;
  /** "28/11/2026 às 09:49:57". */
  quandoCompleto: string;
  /** Nome do usuário, do tablet, "Botão ESP32" ou "Sistema". */
  quem: string;
  /** "Administração", "RH", "Tablet"… */
  quemDetalhe?: string;
  /** Texto em português ("Tablet criado"). */
  acao: string;
  /** O item afetado. */
  onde: string;
  antes: readonly CampoDoRegistro[];
  depois: readonly CampoDoRegistro[];
};

export type AdminRegistroProps = {
  itens: readonly AcaoRegistrada[];
  /** Ação aberta quando a URL não diz (galeria). */
  acaoInicial?: string;
  /** Texto da lista vazia. */
  vazio?: string;
  /** Embaixo da lista, antes do painel no celular ("Carregar mais"). */
  rodapeDaLista?: ReactNode;
};

function Campos({ titulo, campos, vazio }: { titulo: string; campos: readonly CampoDoRegistro[]; vazio: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-14 bg-fundo p-4">
      <span className="text-15 font-bold uppercase text-texto-apoio">{titulo}</span>
      {campos.length === 0 ? (
        <p className="text-16 text-texto-apoio">{vazio}</p>
      ) : (
        <dl className="flex flex-col gap-1.5">
          {campos.map((c) => (
            <div key={c.campo} className="flex min-w-0 flex-col">
              <dt className="text-15 text-texto-apoio">{c.nome}</dt>
              <dd className="break-words text-17 font-semibold">{c.valor}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function AdminRegistro({
  itens,
  acaoInicial,
  vazio = "Nenhuma ação neste período.",
  rodapeDaLista,
}: AdminRegistroProps) {
  const params = useSearchParams();
  const pedido = params.get("acao") ?? acaoInicial ?? null;
  const aberta = itens.find((i) => i.id === pedido) ?? itens[0] ?? null;

  if (itens.length === 0) {
    return (
      <SecaoAdmin
        lista={<EstadoVazio texto={vazio} detalhe="Troque o período ou o tipo de ação para ver mais." />}
      />
    );
  }

  return (
    <SecaoAdmin
      lista={
        <>
          <TabelaCartoes
            rotulo="Ações registradas"
            linhas={itens}
            chaveDaLinha={(i) => i.id}
            corte="tablet"
            linhaSelecionada={aberta?.id ?? null}
            aoTocarLinha={(i) => {
              trocarParametros({ acao: i.id });
              rolarAtePainel();
            }}
            colunas={[
              {
                chave: "quando",
                titulo: "Quando",
                largura: "150px",
                rotuloNoCartao: false,
                alinharCartao: "fim",
                celula: (i) => <span className="text-15 text-texto-2">{i.quando}</span>,
              },
              {
                chave: "quem",
                titulo: "Quem",
                rotuloNoCartao: false,
                celula: (i) => <span className="break-words">{i.quem}</span>,
              },
              {
                chave: "acao",
                titulo: "Ação",
                largura: "minmax(0,1.2fr)",
                rotuloNoCartao: false,
                celula: (i) => <b className="break-words font-bold">{i.acao}</b>,
              },
              {
                chave: "onde",
                titulo: "Onde",
                rotuloNoCartao: false,
                alinharCartao: "fim",
                celula: (i) => <span className="break-words text-texto-2">{i.onde}</span>,
              },
            ]}
            cartao={{ colunas: "minmax(0,1fr) auto", areas: ["acao quando", "quem onde"] }}
          />
          {rodapeDaLista}
        </>
      }
      painel={
        aberta && (
          <CaixaPainel rotulo={`Detalhe: ${aberta.acao}`}>
            <div className="flex flex-col gap-1">
              <h2 className="break-words text-24 font-bold leading-tight">{aberta.acao}</h2>
              <span className="text-16 text-texto-3">{aberta.quandoCompleto}</span>
            </div>
            <dl className="grid grid-cols-1 gap-3 rounded-14 bg-fundo p-4 tablet:grid-cols-2">
              <div className="flex min-w-0 flex-col">
                <dt className="text-15 text-texto-apoio">Quem</dt>
                <dd className="break-words text-17 font-semibold">
                  {aberta.quem}
                  {aberta.quemDetalhe && <span className="font-normal text-texto-apoio"> · {aberta.quemDetalhe}</span>}
                </dd>
              </div>
              <div className="flex min-w-0 flex-col">
                <dt className="text-15 text-texto-apoio">Onde</dt>
                <dd className="break-words text-17 font-semibold">{aberta.onde}</dd>
              </div>
            </dl>
            <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2 largo:grid-cols-1 pc:grid-cols-2">
              <Campos titulo="Antes" campos={aberta.antes} vazio="Nada (o item não existia ou não mudou)." />
              <Campos titulo="Depois" campos={aberta.depois} vazio="Nada registrado." />
            </div>
          </CaixaPainel>
        )
      }
    />
  );
}
