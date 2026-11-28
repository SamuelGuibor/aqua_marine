import Link from "next/link";
import type { ReactNode } from "react";

import { Botao, Icone, type NomeIcone } from "@/components/base";
import { BotaoSair } from "@/components/entrada/BotaoSair";
import { EsqueletoProducao } from "@/components/entrada/EsqueletoProducao";
import { ListaProducao } from "@/components/entrada/ListaProducao";
import type { ResumoDaArea } from "@/components/entrada/producao";
import { Relogio } from "@/components/entrada/Relogio";
import { RodapeDaArea, type RodapeDaAreaProps } from "@/components/entrada/RodapeDaArea";
import { Logo } from "@/components/Logo";

// Tela Área, "Para onde você vai?" (SCRUM-40), quadros Tela-Area-*. Shell estático: cabeçalho,
// título, cartão RH e rodapé. A produção de hoje e a parte do rodapé que depende da sessão e do
// vínculo entram por `producao` e `rodape` (na página, cada um atrás de um <Suspense>).
//
// Arranjo (docs/mapa/area.md §8): de 1024 em diante dois cartões lado a lado esticando na altura;
// de 768 a 1023 um embaixo do outro, Fábrica com a sobra; no celular a página rola.

export type VistaAreaProps = {
  /** Lista "PRODUÇÃO DE HOJE" do cartão Fábrica (ou o esqueleto dela). */
  producao: ReactNode;
  /** Link "Admin" e nota do aparelho. */
  rodape: ReactNode;
  /** Server Action `sair`. Sem ela (galeria), o botão não faz nada. */
  sair?: () => Promise<void>;
  /** Galeria: relógio parado neste texto. */
  horaFixa?: string;
};

const ITENS_RH: readonly { icone: NomeIcone; titulo: string; texto: string }[] = [
  { icone: "relogio", titulo: "Agora", texto: "O que cada setor está fazendo neste momento" },
  { icone: "grafico", titulo: "Desempenho", texto: "Dias, semanas e metas de cada setor" },
  { icone: "pacote", titulo: "Pedidos e estoque", texto: "Ordens de produção e pacotes prontos" },
  { icone: "pausa", titulo: "Pausas", texto: "Por que cada setor parou e por quanto tempo" },
];

export function VistaArea({ producao, rodape, sair, horaFixa }: VistaAreaProps) {
  return (
    <div className="casca-cabe bg-fundo text-texto">
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-borda-nav bg-nav px-4 tablet:h-[84px] tablet:px-8 largo:px-14">
        <Logo tamanho={26} className="tablet:h-9 tablet:w-[263px]" />
        <div className="flex items-center gap-5">
          <Relogio
            fixo={horaFixa}
            className="hidden whitespace-nowrap font-cond text-26 font-bold text-texto-2 tablet:inline"
          />
          <BotaoSair acao={sair} />
        </div>
      </header>

      <main className="casca-cabe-miolo flex flex-col gap-4 px-4 pb-6 pt-5 tablet:gap-6 tablet:px-8 tablet:pb-8 tablet:pt-7 largo:px-14 largo:pt-[30px]">
        <div className="flex flex-col gap-1.5">
          <Relogio
            fixo={horaFixa}
            className="block min-h-[18px] text-15 font-semibold leading-tight text-texto-apoio tablet:hidden"
          />
          <h1 className="font-cond text-32 font-extrabold leading-none tablet:text-44">Para onde você vai?</h1>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 tablet:flex-1 tablet:grid-rows-[1fr_auto] tablet:gap-6 largo:grid-cols-2 largo:grid-rows-none">
          <Cartao href="/fabrica" icone="fabrica" nome="Fábrica" subtitulo="Operação no tablet de cada setor">
            {producao}
          </Cartao>
          <Cartao href="/rh/agora" icone="grafico" nome="RH e gestão" subtitulo="Agora, desempenho, pedidos e pausas">
            <div className="flex flex-1 flex-col justify-end gap-2.5">
              <span className="text-14 font-bold leading-tight tracking-[.08em] text-texto-apoio">O QUE TEM LÁ</span>
              {ITENS_RH.map((item) => (
                <div
                  key={item.titulo}
                  className="flex items-center gap-3.5 rounded-14 border border-fundo-trilho bg-fundo px-3 py-2.5 tablet:px-4 tablet:py-3"
                >
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-12 bg-cartao-selecionado text-acao-claro tablet:h-11 tablet:w-11">
                    <Icone nome={item.icone} tamanho={22} />
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <b className="text-17 font-bold leading-tight tablet:text-19">{item.titulo}</b>
                    <span className="text-14 leading-[1.3] text-texto-apoio tablet:text-15">{item.texto}</span>
                  </span>
                </div>
              ))}
            </div>
          </Cartao>
        </div>

        <footer className="flex shrink-0 flex-col items-stretch gap-x-5 gap-y-3 tablet:flex-row tablet:flex-wrap tablet:items-center">
          <Botao href="/configurar-tablet" variante="secundario" altura={52} icone="tablet" texto={17}>
            Configurar este tablet
          </Botao>
          {rodape}
        </footer>
      </main>
    </div>
  );
}

function Cartao({ href, icone, nome, subtitulo, children }: {
  href: string;
  icone: NomeIcone;
  nome: string;
  subtitulo: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex min-w-0 flex-col gap-4 rounded-20 border border-borda bg-cartao p-5 text-texto no-underline transition-colors hover:border-acao-borda-fraca tablet:gap-5 tablet:rounded-24 tablet:p-7"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-[18px]">
          <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-12 bg-cartao-selecionado text-acao-claro tablet:h-16 tablet:w-16 tablet:rounded-16">
            <Icone nome={icone} tamanho={32} className="h-6 w-6 tablet:h-8 tablet:w-8" />
          </span>
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="font-cond text-30 font-extrabold leading-none tablet:text-42">{nome}</span>
            <span className="text-15 leading-tight text-texto-3 tablet:text-18">{subtitulo}</span>
          </div>
        </div>
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-acao text-texto-branco tablet:h-14 tablet:w-14">
          <Icone nome="seta-direita" tamanho={26} traco={2.5} />
        </span>
      </div>
      {children}
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Galeria: os blocos da página montados com valores de exemplo (lib/exemplos/area.ts).
// ---------------------------------------------------------------------------

export type ProducaoDeExemplo =
  | { estado: "carregando" }
  | { estado: "erro" }
  | { estado: "pronto"; resumo: ResumoDaArea };

export type VistaAreaDeExemploProps = RodapeDaAreaProps & {
  hora: string;
  producao: ProducaoDeExemplo;
};

export function VistaAreaDeExemplo({ hora, producao, aparelho, admin }: VistaAreaDeExemploProps) {
  return (
    <VistaArea
      horaFixa={hora}
      producao={
        producao.estado === "carregando" ? (
          <EsqueletoProducao />
        ) : (
          <ListaProducao
            resumo={producao.estado === "pronto" ? producao.resumo : null}
            falhou={producao.estado === "erro"}
            congelado
          />
        )
      }
      rodape={<RodapeDaArea aparelho={aparelho} admin={admin} />}
    />
  );
}
