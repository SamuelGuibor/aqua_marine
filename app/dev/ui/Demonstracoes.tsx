"use client";

import { useState } from "react";

import {
  Botao,
  ChipFiltro,
  ChipMedida,
  Contador,
  PilulaEstado,
  Pilulas,
  RotuloSetor,
} from "@/components/base";
import { TabelaCartoes } from "@/components/dados/TabelaCartoes";
import type { SetorId } from "@/lib/dominio/tablets";

// Partes da galeria /dev/ui que têm estado (seleção, filtros tirados, contagem).

type TabletDeExemplo = {
  id: string;
  nome: string;
  setor: SetorId;
  codigo: string;
  vinculado: boolean;
};

// Valores do quadro Tela-AdminTablets-TabletH.
const TABLETS: TabletDeExemplo[] = [
  { id: "mont", nome: "Tablet Montagem", setor: "mon", codigo: "TAB-MONT-01", vinculado: true },
  { id: "inj", nome: "Tablet Injetora", setor: "inj", codigo: "TAB-INJE-02", vinculado: false },
  { id: "tes", nome: "Tablet Teste", setor: "tes", codigo: "TAB-TEST-03", vinculado: false },
];

export function TabelaDeTablets({ vazia }: { vazia?: boolean }) {
  const [selecionado, setSelecionado] = useState<string | null>("mont");
  return (
    <TabelaCartoes
      rotulo="Tablets"
      linhas={vazia ? [] : TABLETS}
      chaveDaLinha={(t) => t.id}
      corte="tablet"
      linhaSelecionada={selecionado}
      aoTocarLinha={(t) => setSelecionado(t.id)}
      vazio="Nenhum tablet cadastrado."
      colunas={[
        {
          chave: "nome",
          titulo: "Tablet",
          largura: "minmax(0,1.3fr)",
          rotuloNoCartao: false,
          celula: (t) => <b className="font-bold">{t.nome}</b>,
        },
        {
          chave: "setor",
          titulo: "Setor",
          rotuloNoCartao: false,
          celula: (t) => <RotuloSetor setor={t.setor} tamanho={17} />,
        },
        {
          chave: "codigo",
          titulo: "ID",
          largura: "150px",
          rotuloNoCartao: false,
          alinharCartao: "fim",
          celula: (t) => <span className="text-15 tracking-[.03em] text-texto-2">{t.codigo}</span>,
        },
        {
          chave: "situacao",
          titulo: "Situação",
          largura: "190px",
          rotuloNoCartao: false,
          alinharCartao: "fim",
          celula: (t) => <PilulaEstado estado={t.vinculado ? "vinculado" : "aguardando"} />,
        },
      ]}
      cartao={{ colunas: "minmax(0,1fr) auto", areas: ["nome situacao", "setor codigo"] }}
    />
  );
}

type MesaDeExemplo = {
  n: number;
  operadora: string | null;
  medida: number | null;
  placas: number;
  pulso: string;
};

// Valores do quadro Tela-Mesas-TabletH (parte).
const MESAS: MesaDeExemplo[] = [
  { n: 1, operadora: "Helena", medida: 2, placas: 31, pulso: "09:17:24" },
  { n: 2, operadora: "Helena", medida: 3, placas: 21, pulso: "07:51:53" },
  { n: 5, operadora: null, medida: null, placas: 0, pulso: "09:46:21" },
];

export function TabelaDeMesas() {
  const [placas, setPlacas] = useState<Record<number, number>>(
    Object.fromEntries(MESAS.map((m) => [m.n, m.placas])),
  );
  return (
    <TabelaCartoes
      rotulo="Mesas"
      forma="cartoes"
      linhas={MESAS}
      chaveDaLinha={(m) => String(m.n)}
      corte="posto"
      colunas={[
        {
          chave: "mesa",
          titulo: "Mesa",
          largura: "132px",
          celula: (m) => (
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-full bg-azulejo-botao font-cond text-20 font-extrabold">
                {m.n}
              </span>
              {m.operadora ? (
                <span className="text-14 font-semibold text-boa-claro">ativa</span>
              ) : (
                <span className="text-14 font-semibold text-atencao-claro">configurar</span>
              )}
            </span>
          ),
        },
        {
          chave: "operadora",
          titulo: "Operadora",
          celula: (m) => m.operadora ?? <span className="text-atencao-claro">— nenhuma —</span>,
        },
        {
          chave: "tamanho",
          titulo: "Tamanho da placa",
          celula: (m) =>
            m.medida ? (
              <ChipMedida medida={m.medida} forma="longa" tom="mon" />
            ) : (
              <span className="text-atencao-claro">— nenhum —</span>
            ),
        },
        {
          chave: "placas",
          titulo: "Placas hoje",
          largura: "104px",
          alinharTabela: "fim",
          celula: (m) => (
            <b className="font-cond text-34 font-extrabold leading-none">{placas[m.n]}</b>
          ),
        },
        {
          chave: "pulso",
          titulo: "Último pulso",
          largura: "110px",
          celula: (m) => <span className="text-16 text-texto-2">{m.pulso}</span>,
        },
        {
          chave: "corrigir",
          titulo: "Corrigir",
          largura: "128px",
          alinharCartao: "fim",
          alinharTabela: "fim",
          rotuloNoCartao: false,
          celula: (m) => (
            <span className="inline-flex gap-2">
              <Contador
                porte="pacote"
                soMenos
                valor={placas[m.n]}
                aoMudar={(v) => setPlacas((atual) => ({ ...atual, [m.n]: v }))}
                rotulos={{
                  menos: `Remover uma placa da mesa ${m.n}`,
                  mais: `Somar uma placa à mesa ${m.n}`,
                }}
                className="[&>output]:sr-only"
              />
            </span>
          ),
        },
      ]}
      intermediario={{
        corte: "tablet",
        colunas: "120px minmax(0,1fr) minmax(0,1fr) auto",
        areas: ["mesa operadora tamanho corrigir", "placas pulso pulso corrigir"],
      }}
      cartao={{
        colunas: "minmax(0,1fr) minmax(0,1fr)",
        areas: ["mesa corrigir", "operadora tamanho", "placas pulso"],
      }}
    />
  );
}

const MEDIDAS = ["2", "3", "4", "5"];

export function FiltrosAtivos() {
  const [ativos, setAtivos] = useState<string[]>(["3", "4"]);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {ativos.map((m) => (
        <ChipFiltro
          key={m}
          rotulo={`${m} m`}
          aoTirar={() => setAtivos((atual) => atual.filter((x) => x !== m))}
        />
      ))}
      {ativos.length === 0 && <span className="text-16 text-texto-apoio">Nenhum filtro ativo.</span>}
      <Botao variante="texto" onClick={() => setAtivos(MEDIDAS)}>
        Pôr os filtros de volta
      </Botao>
    </div>
  );
}

export function PilulasControladas() {
  const [setores, setSetores] = useState<string[]>(["inj", "mon"]);
  return (
    <div className="flex flex-col gap-2">
      <Pilulas
        multipla
        rotulo="Setores"
        valores={setores}
        aoMudar={setSetores}
        opcoes={[
          { valor: "inj", texto: "Injetora", setor: "inj" },
          { valor: "mon", texto: "Montagem", setor: "mon" },
          { valor: "tes", texto: "Teste & Embalagem", setor: "tes" },
        ]}
      />
      <p className="text-15 text-texto-apoio">Escolhidos: {setores.join(", ") || "nenhum"}</p>
    </div>
  );
}

export function ContadorComAviso() {
  const [minutos, setMinutos] = useState(5);
  const [mudancas, setMudancas] = useState(0);
  return (
    <div className="flex flex-col gap-2">
      <Contador
        porte="painel"
        valor={minutos}
        min={0}
        max={6}
        unidade="minutos"
        aoMudar={(v) => {
          setMinutos(v);
          setMudancas((n) => n + 1);
        }}
        rotulos={{ menos: "Tirar um minuto", mais: "Somar um minuto" }}
      />
      <p className="text-15 text-texto-apoio">
        aoMudar chamado {mudancas} {mudancas === 1 ? "vez" : "vezes"} · mínimo 0, máximo 6
      </p>
    </div>
  );
}
