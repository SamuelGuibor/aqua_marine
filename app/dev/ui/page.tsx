import type { Metadata } from "next";
import { type CSSProperties, Suspense } from "react";

import {
  Azulejo,
  Botao,
  BotaoVoltar,
  CaixaMarcar,
  CampoBusca,
  CampoSenha,
  CampoTexto,
  Cartao,
  ChipMedida,
  Contador,
  Esqueleto,
  EstadoErro,
  EstadoVazio,
  GradeAzulejos,
  Icone,
  NOMES_DE_ICONE,
  PilulaEstado,
  Pilulas,
  RotuloSetor,
  Segmentado,
  Selecao,
  type EstadoPilula,
  type VarianteBotao,
} from "@/components/base";
import { BarraProgresso } from "@/components/graficos/BarraProgresso";
import {
  formatarData,
  formatarDuracao,
  formatarDuracaoLonga,
  formatarMedida,
  formatarNumero,
  formatarPorcentagem,
  plural,
} from "@/lib/formatar";
import { cores } from "@/lib/tema/tokens";

import {
  ContadorComAviso,
  FiltrosAtivos,
  PilulasControladas,
  TabelaDeMesas,
  TabelaDeTablets,
} from "./Demonstracoes";
import { SecaoGraficos } from "./Graficos";
import { GaleriaSobreposicoes } from "./Sobreposicoes";
import { Amostra, FOCO_SIMULADO, PRESSIONADO_SIMULADO, Secao } from "./Secao";

// Galeria dos componentes de base (SCRUM-26), da TabelaCartoes e das sobreposições (SCRUM-27) e dos gráficos (SCRUM-28).
// Como tudo em /dev/*, só existe com GALERIA_TELAS=ligada (proxy.ts).

export const metadata: Metadata = {
  title: "Galeria de componentes · AquaPulse",
  robots: { index: false },
};

type Busca = Record<string, string | string[] | undefined>;

export default function PaginaDaGaleriaUI({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={null}>
      <Galeria searchParams={searchParams} />
    </Suspense>
  );
}

const SECOES = [
  ["botao", "Botão"],
  ["cartao", "Cartão"],
  ["azulejo", "Azulejo"],
  ["pilula", "Pílula e rótulos"],
  ["escolha", "Escolhas"],
  ["contador", "Contador"],
  ["campos", "Campos"],
  ["estados", "Estados"],
  ["tabela", "Tabela"],
  ["sobreposicao", "Sobreposição"],
  ["graficos", "Gráficos"],
  ["barra", "Barra"],
  ["icones", "Ícones"],
  ["formatar", "Formatar"],
] as const;

const VARIANTES: VarianteBotao[] = [
  "primario",
  "secundario",
  "contorno",
  "atencao",
  "perigo",
  "tracejado",
  "texto",
];

const ESTADOS_PILULA: EstadoPilula[] = [
  "rodando",
  "pausado",
  "parada-sem-motivo",
  "sem-producao",
  "fechado",
  "vinculado",
  "aguardando",
  "ativa",
  "configurar",
];

const OPCOES_MEDIDA = [
  { valor: "todas", texto: "Todas" },
  { valor: "2", texto: "2 m", titulo: "2 metros" },
  { valor: "3", texto: "3 m", titulo: "3 metros" },
  { valor: "4", texto: "4 m", titulo: "4 metros" },
  { valor: "5", texto: "5 m", titulo: "5 metros" },
];

const OPCOES_PERIODO = [
  { valor: "hoje", texto: "Hoje" },
  { valor: "7d", texto: "7 dias", titulo: "Últimos 7 dias" },
  { valor: "mes", texto: "Mês" },
];

const SETORES = [
  { valor: "inj", texto: "Injetora" },
  { valor: "mon", texto: "Montagem" },
  { valor: "tes", texto: "Teste & Embalagem" },
];

function texto(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

async function Galeria({ searchParams }: { searchParams: Promise<Busca> }) {
  const busca = await searchParams;
  const medida = texto(busca.medida) ?? "todas";
  const periodo = texto(busca.periodo) ?? "hoje";

  return (
    // A conferência de largura espera por este atributo antes de medir.
    <div data-galeria="ui" className="mx-auto flex w-full max-w-[1360px] flex-col gap-10 px-4 pb-16 pt-6 tablet:px-6">
      <header className="flex flex-col gap-3">
        <p className="text-14 font-bold uppercase tracking-[.12em] text-acao-claro">AquaPulse · desenvolvimento</p>
        <h1 className="font-cond text-34 font-extrabold leading-none tablet:text-44">Componentes de base</h1>
        <p className="max-w-3xl text-16 text-texto-apoio">
          Cada peça com as variantes e os estados normal, foco, pressionado, desabilitado e erro. “Foco” e
          “pressionado” aparecem simulados; use Tab para ver o foco de verdade. Importe de{" "}
          <code className="text-texto-2">@/components/base</code>.
        </p>
        <nav aria-label="Seções" className="flex flex-wrap gap-x-1">
          {SECOES.map(([id, nome]) => (
            <a
              key={id}
              href={`#${id}`}
              className="h-toque inline-flex items-center px-2 text-15 font-semibold text-acao-claro underline-offset-4 hover:underline"
            >
              {nome}
            </a>
          ))}
        </nav>
      </header>

      <Secao
        id="botao"
        titulo="Botao e BotaoVoltar"
        descricao="Variantes × estados. Altura padrão “toque”: 48 no celular, 44 no tablet, 40 no PC com mouse."
      >
        {VARIANTES.map((variante) => (
          <Amostra key={variante} legenda={variante}>
            <Botao variante={variante}>Normal</Botao>
            <Botao variante={variante} className={FOCO_SIMULADO}>
              Foco
            </Botao>
            <Botao variante={variante} className={PRESSIONADO_SIMULADO} data-simulado="">
              Pressionado
            </Botao>
            <Botao variante={variante} disabled>
              Desabilitado
            </Botao>
          </Amostra>
        ))}
        <Amostra legenda="Alturas 40 e 44 (abaixo do alvo do celular: só onde a tela pede)" alvoFixo>
          <Botao altura={40}>Altura 40</Botao>
          <Botao altura={44}>Altura 44</Botao>
        </Amostra>
        <Amostra legenda="Alturas 48 a 64 e h-toque">
          <Botao altura={48}>48</Botao>
          <Botao altura={52}>52</Botao>
          <Botao altura={56}>56</Botao>
          <Botao altura={60}>60</Botao>
          <Botao altura={64}>64</Botao>
          <Botao altura="toque" data-amostra="botao-toque">
            h-toque
          </Botao>
        </Amostra>
        <Amostra legenda="Com ícone, só ícone, carregando, link">
          <Botao icone="mais">Novo tablet</Botao>
          <Botao iconeDepois="seta-direita" altura={60}>
            Entrar
          </Botao>
          <Botao variante="secundario" soIcone icone="copiar" aria-label="Copiar ID" />
          <Botao variante="contorno" soIcone icone="x" aria-label="Fechar" altura={52} />
          <Botao carregando>Entrando…</Botao>
          <Botao href="/dev/ui#botao" variante="contorno" icone="seta-direita">
            É um link
          </Botao>
        </Amostra>
        <Amostra legenda="Largura total; par de rodapé (divide a largura no celular)" className="flex-col items-stretch">
          <Botao larguraTotal altura={60} iconeDepois="seta-direita" className="tablet:min-h-[68px] tablet:text-21 largo:min-h-[60px] largo:text-19">
            Entrar (60 · 68 no tablet em pé)
          </Botao>
          <div className="grid grid-cols-2 gap-2.5 tablet:flex tablet:justify-end">
            <Botao variante="contorno" altura={52}>
              Cancelar
            </Botao>
            <Botao altura={52}>Criar e gerar ID</Botao>
          </div>
        </Amostra>
        <Amostra legenda="BotaoVoltar: responsivo (48 → 52), 48 e 52">
          <BotaoVoltar href="/dev/ui" rotulo="Voltar para a galeria" />
          <BotaoVoltar href="/dev/ui" rotulo="Voltar (48)" tamanho={48} />
          <BotaoVoltar href="/dev/ui" rotulo="Voltar (52)" tamanho={52} />
        </Amostra>
      </Secao>

      <Secao id="cartao" titulo="Cartao" descricao="Variantes, borda do setor e raiz como link, botão ou seção.">
        <div className="grid gap-3 tablet:grid-cols-2 pc:grid-cols-3">
          <Cartao>
            <p className="text-17 font-bold">Padrão</p>
            <p className="text-15 text-texto-apoio">bg-cartao, borda padrão.</p>
          </Cartao>
          <Cartao variante="parado">
            <p className="text-17 font-bold text-atencao-claro">Parado</p>
            <p className="text-15 text-atencao-claro-2">Setor parado sem motivo.</p>
          </Cartao>
          <Cartao variante="alerta">
            <p className="text-17 font-bold text-perda-claro">Alerta</p>
            <p className="text-15 text-perda-claro-2">Revisar fechamento.</p>
          </Cartao>
          <Cartao variante="selecionado">
            <p className="text-17 font-bold">Selecionado</p>
            <p className="text-15 text-texto-apoio">Borda 2 px azul.</p>
          </Cartao>
          <Cartao variante="aberto">
            <p className="text-17 font-bold">Aberto</p>
            <p className="text-15 text-texto-apoio">Dia aberto no histórico.</p>
          </Cartao>
          <Cartao bordaSetor="mon" espaco="g" raio={18}>
            <RotuloSetor setor="mon" caixaAlta tamanho={14} />
            <p className="mt-2 font-cond text-40 font-extrabold leading-none">117</p>
          </Cartao>
          <Cartao como="a" href="/dev/ui#cartao" espaco="gg" raio={24}>
            <p className="text-19 font-bold">Cartão que é link</p>
            <p className="text-15 text-texto-apoio">Hover clareia a borda; toque encolhe.</p>
          </Cartao>
          <Cartao como="button" variante="padrao" ativo={false}>
            <p className="text-17 font-bold">Cartão que é botão</p>
            <p className="text-15 text-texto-apoio">aria-pressed.</p>
          </Cartao>
          <Cartao como="section" aria-label="Cartão seção" className={FOCO_SIMULADO}>
            <p className="text-17 font-bold">Foco (simulado)</p>
          </Cartao>
        </div>
      </Secao>

      <Secao id="azulejo" titulo="Azulejo e GradeAzulejos" descricao="Lote: 3×2 de 1024 para cima, 2×3 abaixo.">
        <GradeAzulejos colunas={{ base: 2, largo: 3 }}>
          <Azulejo rotulo="Boas" valor="76" tom="boa" />
          <Azulejo rotulo="Perdas" valor="4" tom="perda" />
          <Azulejo rotulo="Vazias" valor="2" tom="atencao" />
          <Azulejo rotulo="Tamanho" valor="3 m" />
          <Azulejo rotulo="Área" valor={formatarMedida(3).split(" · ")[1]} nota="por placa" />
          <Azulejo rotulo="Setor" valor="28%" tom="setor" />
        </GradeAzulejos>
      </Secao>

      <Secao id="pilula" titulo="PilulaEstado, RotuloSetor e ChipMedida">
        <Amostra legenda="Estados">
          {ESTADOS_PILULA.map((estado) => (
            <PilulaEstado key={estado} estado={estado} />
          ))}
          <PilulaEstado estado="rodando" pulsando texto="Rodando (pulsando)" />
        </Amostra>
        <Amostra legenda="Texto longo numa caixa de 200 px (CA4)">
          <div data-amostra="pilula-200" className="w-[200px] rounded-12 border border-borda bg-cartao p-2">
            <PilulaEstado estado="pausado" texto="Pausado · Manutenção · Troca de molde da cabeça 2" />
          </div>
        </Amostra>
        <Amostra legenda="RotuloSetor">
          <RotuloSetor setor="inj" />
          <RotuloSetor setor="mon" />
          <RotuloSetor setor="tes" />
          <RotuloSetor setor="tes" curto />
          <RotuloSetor setor="inj" caixaAlta tamanho={14} quadrado={12} sufixo="Produção de placas" />
        </Amostra>
        <Amostra legenda="ChipMedida: curto, longo, com extra, vazio, tons">
          <ChipMedida medida={3} />
          <ChipMedida medida={3} forma="longa" />
          <ChipMedida medida={3} extra={76} />
          <ChipMedida medida={3} extra="15 pacotes" tom="acao" />
          <ChipMedida medida={2} forma="longa" tom="mon" />
          <ChipMedida medida={2} vazio />
          <ChipMedida medida={2} vazio textoVazio="sem produção" />
        </Amostra>
      </Secao>

      <Secao
        id="escolha"
        titulo="Segmentado, Pilulas e ChipFiltro"
        descricao="O Segmentado grava na URL (?medida=, ?periodo=) com <Link replace>; funciona sem JavaScript."
      >
        <Amostra legenda={`Segmentado · medida = ${medida}`}>
          <Segmentado
            rotulo="Medida"
            opcoes={OPCOES_MEDIDA}
            valor={medida}
            valorPadrao="todas"
            parametro="medida"
            caminho="/dev/ui"
            parametrosAtuais={busca}
          />
        </Amostra>
        <Amostra legenda={`Segmentado de largura total · período = ${periodo}`} className="block">
          <Segmentado
            rotulo="Período"
            opcoes={OPCOES_PERIODO}
            valor={periodo}
            valorPadrao="hoje"
            parametro="periodo"
            caminho="/dev/ui"
            parametrosAtuais={busca}
            larguraTotal
          />
        </Amostra>
        <Amostra legenda="Pilulas · escolha única (solta), com uma desabilitada">
          <Pilulas
            rotulo="Formato"
            valorInicial="pdf"
            opcoes={[
              { valor: "pdf", texto: "PDF" },
              { valor: "excel", texto: "Excel" },
              { valor: "csv", texto: "CSV", desabilitada: true },
            ]}
          />
        </Amostra>
        <Amostra legenda="Pilulas · múltipla, com cor do setor (controlada)">
          <PilulasControladas />
        </Amostra>
        <Amostra legenda="Pilulas · todas desabilitadas">
          <Pilulas rotulo="Setor" disabled valorInicial="mon" opcoes={SETORES} />
        </Amostra>
        <Amostra legenda="ChipFiltro · toque tira o filtro">
          <FiltrosAtivos />
        </Amostra>
      </Secao>

      <Secao
        id="contador"
        titulo="Contador"
        descricao="No mínimo o “−” fica com opacidade .4 e desabilitado; no máximo, o “+”."
      >
        <Amostra legenda="Mesa (60×56, valor 46)">
          <Contador porte="mesa" valorInicial={31} rotulos={{ menos: "Tirar uma placa", mais: "Somar uma placa" }} />
        </Amostra>
        <Amostra legenda="Pacote (64×52, valor 40)">
          <Contador porte="pacote" valorInicial={15} max={20} rotulos={{ menos: "Tirar uma placa do pacote", mais: "Somar uma placa ao pacote" }} />
        </Amostra>
        <Amostra legenda="Painel (48 no celular, 44 do tablet para cima) · em zero">
          <Contador porte="painel" valorInicial={0} rotulos={{ menos: "Tirar um", mais: "Somar um" }} />
        </Amostra>
        <Amostra legenda="Controlado, com máximo 6">
          <ContadorComAviso />
        </Amostra>
        <Amostra legenda="Desabilitado">
          <Contador porte="painel" valorInicial={3} disabled rotulos={{ menos: "Tirar um", mais: "Somar um" }} />
        </Amostra>
      </Secao>

      <Secao
        id="campos"
        titulo="CampoTexto, CampoSenha, Selecao, CaixaMarcar e CampoBusca"
        descricao="Rótulo, dica e erro (aria-invalid + aria-describedby). Altura e fonte por largura pela tela."
      >
        <div className="grid gap-6 tablet:grid-cols-2">
          <CampoTexto rotulo="Nome" placeholder="Ex.: Tablet Injetora 2" name="nome" autoComplete="off" />
          <CampoTexto
            rotulo="Nome (foco simulado)"
            defaultValue="Tablet Injetora 2"
            classeCaixa="ring-acao-selecao outline outline-[3px] outline-offset-2 outline-acao-claro-2"
          />
          <CampoTexto rotulo="Nome" dica="Aparece no histórico como origem dos registros." placeholder="Ex.: Tablet Montagem" />
          <CampoTexto rotulo="Nome" defaultValue="Tablet Montagem" erro="Já existe um tablet com esse nome." />
          <CampoTexto rotulo="Nome (desabilitado)" defaultValue="Tablet Teste" disabled />
          <CampoTexto rotulo="ID (só leitura)" defaultValue="TAB-MONT-01" readOnly classeEntrada="tracking-[.04em]" />
          <CampoTexto
            rotulo="ID do tablet (60 · 68 no tablet em pé · 60 a partir de 1024)"
            placeholder="TAB-XXXX-00"
            altura={60}
            classeCaixa="tablet:h-[68px] largo:h-[60px]"
            classeEntrada="uppercase tablet:text-21 largo:text-19"
            autoCapitalize="characters"
            inputMode="text"
          />
          <CampoSenha
            rotulo="Senha de acesso"
            placeholder="Digite a senha"
            autoComplete="current-password"
            name="senha"
            altura={60}
            classeCaixa="tablet:h-[68px] largo:h-[60px]"
            classeEntrada="tablet:text-21 largo:text-19"
            classeOlho="tablet:h-14 tablet:w-14 largo:h-12 largo:w-12"
          />
          <CampoSenha rotulo="Senha (erro)" altura={60} defaultValue="1234" erro="Senha incorreta. Confira e tente de novo." />
          <CampoSenha rotulo="Senha (desabilitada)" altura={60} disabled />
          <Selecao
            rotulo="Setor"
            vazio="Escolha o setor"
            opcoes={SETORES}
            defaultValue=""
          />
          <Selecao rotulo="Setor (erro)" opcoes={SETORES} defaultValue="inj" erro="Escolha um setor." />
          <Selecao rotulo="Setor (desabilitado)" opcoes={SETORES} defaultValue="mon" disabled dica="Não muda depois do vínculo." />
          <div className="flex flex-col gap-1">
            <CaixaMarcar rotulo="Manter a tela sempre ligada" defaultChecked />
            <CaixaMarcar rotulo="Tela cheia" dica="Esconde a barra do navegador." />
            <CaixaMarcar rotulo="Li e confirmo" erro="Marque para continuar." />
            <CaixaMarcar rotulo="Desabilitada" disabled />
          </div>
          <div className="flex flex-col gap-4">
            <CampoBusca rotulo="Buscar operadora" className="w-full tablet:w-[260px]" />
            <CampoBusca rotulo="Buscar dia" altura={56} className="w-full tablet:w-[260px]" />
          </div>
        </div>
      </Secao>

      <Secao id="estados" titulo="EstadoVazio, Esqueleto e EstadoErro" descricao="Carregando e erro: padrão aprovado no SCRUM-26.">
        <EstadoVazio
          icone="tablet"
          texto="Nenhum tablet cadastrado"
          detalhe="Crie o primeiro tablet para gerar o ID e o QR code."
          acao={<Botao icone="mais">Novo tablet</Botao>}
        />
        <div className="grid gap-4 tablet:grid-cols-3">
          <Esqueleto forma="titulo" className="w-2/3" />
          <Esqueleto forma="linha" quantas={3} />
          <Esqueleto forma="bloco" />
        </div>
        <EstadoErro hrefTentar="/dev/ui#estados" />
        <EstadoErro titulo="Sem conexão com o servidor" texto="Os números desta tela podem estar atrasados." />
      </Secao>

      <Secao
        id="tabela"
        titulo="TabelaCartoes"
        descricao="Uma marcação só: tabela com cabeçalho a partir do corte; abaixo, cartão com as mesmas células."
      >
        <Amostra legenda="Admin › Tablets: tabela a partir de 768; cartão de 2 linhas no celular. Toque seleciona." className="block">
          <TabelaDeTablets />
        </Amostra>
        <Amostra legenda="Lista vazia" className="block">
          <TabelaDeTablets vazia />
        </Amostra>
        <Amostra
          legenda="Mesas: tabela a partir de 1280; cartão de 4 colunas entre 768 e 1279; cartão de 2 colunas no celular"
          className="block"
        >
          <TabelaDeMesas />
        </Amostra>
      </Secao>

      <Secao
        id="sobreposicao"
        titulo="Sobreposicao, filtros e MenuMais"
        descricao="Um <dialog> só: painel lateral (480, 1180, 400) ou caixa do tablet para cima, tela cheia no celular. Abre por ?painel= e o voltar fecha."
      >
        <Suspense fallback={null}>
          <GaleriaSobreposicoes />
        </Suspense>
      </Secao>

      <SecaoGraficos />

      <Secao id="barra" titulo="BarraProgresso" descricao="pct travado entre 0 e 100; alturas 6, 8, 10 e 16.">
        <div className="grid gap-4 tablet:grid-cols-2">
          <Amostra legenda="28% · altura 6 · cor da Injetora" className="block">
            <BarraProgresso pct={28} altura={6} cor="bg-setor-inj" rotulo="Injetora: 76 de 270, 28% da meta" />
          </Amostra>
          <Amostra legenda="65% · altura 8 · cor por variável (--setor)" className="block">
            <div className="w-full" style={{ "--setor": cores.setor.mon.DEFAULT } as CSSProperties}>
              <BarraProgresso pct={65} cor="var(--setor)" rotulo="Montagem: 65% da meta" />
            </div>
          </Amostra>
          <Amostra legenda="143% → cheia · altura 10 · boa" className="block">
            <BarraProgresso pct={143} altura={10} cor="bg-boa" rotulo="Teste: 386 de 270, 143% da meta" />
          </Amostra>
          <Amostra legenda="0% · altura 16 · só o trilho" className="block">
            <BarraProgresso pct={0} altura={16} rotulo="Sem produção hoje, 0% da meta" />
          </Amostra>
        </div>
      </Secao>

      <Secao id="icones" titulo="Icone" descricao="SVG de traço, cor do texto. Sem rótulo é enfeite (aria-hidden).">
        <ul className="grid grid-cols-2 gap-2 tablet:grid-cols-4 pc:grid-cols-6">
          {NOMES_DE_ICONE.map((nome) => (
            <li key={nome} className="flex items-center gap-3 rounded-12 border border-borda bg-cartao px-3 py-2.5">
              <Icone nome={nome} tamanho={24} className="text-texto-2" />
              <span className="truncate text-14 text-texto-apoio">{nome}</span>
            </li>
          ))}
        </ul>
      </Secao>

      <Secao id="formatar" titulo="lib/formatar.ts">
        <dl className="grid gap-x-6 gap-y-2 text-16 tablet:grid-cols-[auto_1fr]">
          {(
            [
              ["formatarNumero(1346)", formatarNumero(1346)],
              ["formatarPorcentagem(0.971)", formatarPorcentagem(0.971)],
              ["formatarMedida(3)", formatarMedida(3)],
              ["formatarDuracao(634)", formatarDuracao(634)],
              ["formatarDuracao(7)", formatarDuracao(7)],
              ["formatarDuracaoLonga(141)", formatarDuracaoLonga(141)],
              ['formatarData("2026-11-10")', formatarData("2026-11-10")],
              ['plural(1346, "placa")', plural(1346, "placa")],
            ] as const
          ).map(([chamada, resultado]) => (
            <div key={chamada} className="contents">
              <dt className="font-mono text-15 text-texto-apoio">{chamada}</dt>
              <dd className="font-semibold text-texto">{resultado}</dd>
            </div>
          ))}
        </dl>
      </Secao>
    </div>
  );
}
