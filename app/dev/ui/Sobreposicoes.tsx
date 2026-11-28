"use client";

import { Azulejo, Botao, GradeAzulejos } from "@/components/base";
import {
  BarraFiltros,
  type FormaSobreposicao,
  type GrupoFiltro,
  type LarguraSobreposicao,
  MenuMais,
  Sobreposicao,
} from "@/components/sobreposicao";
import { useSobreposicaoNaUrl } from "@/hooks/useParametroUrl";

import { Amostra } from "./Secao";

// Galeria das sobreposições (SCRUM-27 CA1–CA6). Cada uma abre por ?painel=<valor>: dá para recarregar
// com o parâmetro e o "voltar" do navegador fecha. Precisa de <Suspense> em volta (useSearchParams).

type Exemplo = {
  valor: string;
  botao: string;
  titulo: string;
  forma: FormaSobreposicao;
  largura: LarguraSobreposicao;
  fechaFora?: boolean;
  veu?: "gaveta";
};

const EXEMPLOS: readonly Exemplo[] = [
  { valor: "exemplo", botao: "Painel 480", titulo: "Metas do mês", forma: "painel", largura: 480 },
  { valor: "largo", botao: "Painel largo 1180", titulo: "Exportar relatório", forma: "painel", largura: 1180 },
  { valor: "gaveta", botao: "Gaveta 400", titulo: "Operadoras", forma: "painel", largura: 400, veu: "gaveta" },
  { valor: "caixa", botao: "Caixa 1040", titulo: "Classificar parada", forma: "caixa", largura: 1040, fechaFora: false },
];

const GRUPOS: readonly GrupoFiltro[] = [
  {
    chave: "setor",
    titulo: "Setor",
    multipla: true,
    opcoes: [
      { valor: "inj", texto: "Injetora", setor: "inj" },
      { valor: "mon", texto: "Montagem", setor: "mon" },
      { valor: "tes", texto: "Teste & Embalagem", setor: "tes" },
    ],
  },
  {
    chave: "periodo",
    titulo: "Período",
    opcoes: [
      { valor: "hoje", texto: "Hoje" },
      { valor: "7d", texto: "7 dias" },
      { valor: "mes", texto: "Mês" },
    ],
  },
];

const MAIS: readonly GrupoFiltro[] = [
  {
    chave: "medida",
    titulo: "Tamanho",
    multipla: true,
    opcoes: ["2", "3", "4", "5"].map((m) => ({ valor: m, texto: `${m} m` })),
  },
];

function CorpoLongo() {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-16 text-texto-2">
        O corpo rola sozinho; o cabeçalho e o rodapé ficam parados e a página de trás não se mexe.
      </p>
      <GradeAzulejos colunas={{ base: 2, largo: 3 }}>
        <Azulejo rotulo="Meta do dia" valor="270" />
        <Azulejo rotulo="Dias úteis" valor="21" />
        <Azulejo rotulo="Meta do mês" valor="5.670" />
      </GradeAzulejos>
      {Array.from({ length: 24 }, (_, i) => (
        <p key={i} className="rounded-12 border border-borda bg-cartao p-3 text-16">
          Linha {i + 1} do corpo
        </p>
      ))}
    </div>
  );
}

function ExemploDeSobreposicao({ exemplo }: { exemplo: Exemplo }) {
  const s = useSobreposicaoNaUrl("painel", exemplo.valor);
  return (
    <>
      <Botao variante="secundario" onClick={() => s.abrir()} aria-haspopup="dialog">
        {exemplo.botao}
      </Botao>
      <Sobreposicao
        aberta={s.aberta}
        aoFechar={s.fechar}
        titulo={exemplo.titulo}
        forma={exemplo.forma}
        largura={exemplo.largura}
        fechaFora={exemplo.fechaFora}
        veu={exemplo.veu}
        rotuloVoltar="Componentes"
        rodape={
          <>
            <Botao variante="contorno" onClick={s.fechar}>
              Cancelar
            </Botao>
            <Botao variante="primario" onClick={s.fechar}>
              Salvar
            </Botao>
          </>
        }
      >
        <CorpoLongo />
      </Sobreposicao>
    </>
  );
}

export function GaleriaSobreposicoes() {
  return (
    <div className="flex flex-col gap-6">
      <Amostra legenda="Abre por ?painel= (painel lateral no tablet e no PC, tela cheia no celular)">
        {EXEMPLOS.map((e) => (
          <ExemploDeSobreposicao key={e.valor} exemplo={e} />
        ))}
      </Amostra>
      <Amostra legenda="Filtros: à vista do tablet para cima; no celular, botão com selo e folha de baixo" className="items-start">
        <BarraFiltros grupos={GRUPOS} mais={MAIS} className="w-full" />
      </Amostra>
      <Amostra legenda="MenuMais (⋯)">
        <MenuMais
          itens={[
            { rotulo: "Exportar", icone: "pacote" },
            { rotulo: "Metas", icone: "grafico" },
            { rotulo: "Sair", icone: "sair", perigo: true },
          ]}
        />
      </Amostra>
    </div>
  );
}
