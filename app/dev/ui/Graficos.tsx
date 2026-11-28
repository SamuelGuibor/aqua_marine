import type { CSSProperties, ReactNode } from "react";

import { AnelMeta } from "@/components/graficos/AnelMeta";
import { BarraDividida, type ParteDividida } from "@/components/graficos/BarraDividida";
import { BarraMeta, LegendaBarraMeta } from "@/components/graficos/BarraMeta";
import { BarraProgresso } from "@/components/graficos/BarraProgresso";
import { BarrasHorizontais } from "@/components/graficos/BarrasHorizontais";
import { BarrasPorDia } from "@/components/graficos/BarrasPorDia";
import { ColunaNivel, LegendaNivel } from "@/components/graficos/ColunaNivel";
import { EtapasPedido } from "@/components/graficos/EtapasPedido";
import { TrilhasDoDia } from "@/components/graficos/TrilhasDoDia";
import { formatarNumero } from "@/lib/formatar";
import { COR_SETOR, fundoDaPausa } from "@/lib/graficos/cores";
import { cores } from "@/lib/tema/tokens";

import { DemoMatriz, DemoPausas, DemoPorDia } from "./GraficosTocaveis";
import { Amostra, Secao } from "./Secao";

// Galeria dos gráficos (SCRUM-28), com os valores de exemplo do protótipo. Server Component:
// só as demonstrações tocáveis (GraficosTocaveis) rodam no cliente.

/** Bloco com o fundo do cartão do RH, como na tela. */
function Bloco({ titulo, extra, children }: { titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-16 border border-borda bg-cartao p-4 tablet:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="font-cond text-22 font-extrabold leading-tight">{titulo}</h3>
        {extra}
      </div>
      {children}
    </div>
  );
}

const SETORES_ANEL = [
  { id: "inj", nome: "Injetora", feito: 76, pct: 28 },
  { id: "mon", nome: "Montagem", feito: 386, pct: 143 },
  { id: "tes", nome: "Teste & Embalagem", feito: 0, pct: 0 },
] as const;

// Metas do mês: 5.670 por setor, 5 dias com produção, 15 dias úteis restantes, esperado até ontem 24%.
const META_MES = 5670;
const METAS = [
  { id: "inj", nome: "Injetora", feito: 1504 },
  { id: "mon", nome: "Montagem", feito: 1696 },
  { id: "tes", nome: "Teste & Embalagem", feito: 1440 },
].map((m) => {
  const pct = Math.round((m.feito / META_MES) * 100);
  const fim = Math.round(m.feito + (m.feito / 5) * 15);
  return {
    ...m,
    pct,
    fim,
    projecao: (fim / META_MES) * 100,
    faz: Math.round(m.feito / 5),
    precisa: Math.ceil((META_MES - m.feito) / 15),
    cor: COR_SETOR[m.id as keyof typeof COR_SETOR],
  };
});

const EFICIENCIA: { titulo: string; valor: string; unidade?: string; cor: string; rotulo: string; partes: ParteDividida[] }[] = [
  {
    titulo: "EFICIÊNCIA INJETORA",
    valor: "97,8%",
    cor: "text-boa-claro",
    rotulo: "Eficiência da injetora: 97,8% boas, 2,2% perdas",
    partes: [
      { valor: 97.8, texto: "97,8%", rotulo: "boas", cor: cores.boa.DEFAULT },
      { valor: 2.2, texto: "2,2%", rotulo: "perdas", cor: cores.perda.DEFAULT },
    ],
  },
  {
    titulo: "APROVAÇÃO NO TESTE",
    valor: "86,6%",
    cor: "text-atencao-claro",
    rotulo: "Aprovação no teste: 86,6% aprovadas, 13,4% reprovadas",
    partes: [
      { valor: 86.6, texto: "86,6%", rotulo: "aprovadas", cor: cores.boa.DEFAULT },
      { valor: 13.4, texto: "13,4%", rotulo: "reprovadas", cor: cores.perda.DEFAULT },
    ],
  },
  {
    titulo: "TEMPO",
    valor: "137h51",
    unidade: "produtivo",
    cor: "text-texto",
    rotulo: "Tempo: 137h51 produtivo (96,7%), 4h41 parado (3,3%)",
    partes: [
      { valor: 96.7, texto: "96,7%", rotulo: "produtivo", cor: cores.boa.DEFAULT },
      { valor: 3.3, texto: "4h41", rotulo: "parado", cor: cores.atencao.DEFAULT },
    ],
  },
  {
    titulo: "PARADAS POR MOTIVO",
    valor: "1h46",
    unidade: "manutenção",
    cor: "text-perda-claro",
    rotulo: "Paradas por motivo: manutenção 1h46 (38%), falta de material 1h05 (23%), troca de medida 48 min (17%), outros 1h02 (22%)",
    partes: [
      { valor: 37.7, texto: "38%", rotulo: "manutenção", cor: fundoDaPausa("manutencao") },
      { valor: 23.1, texto: "23%", rotulo: "material", cor: fundoDaPausa("material") },
      { valor: 17.1, texto: "17%", rotulo: "troca", cor: fundoDaPausa("troca") },
      { valor: 22.1, texto: "22%", rotulo: "outros", cor: fundoDaPausa("outro") },
    ],
  },
];

export function SecaoGraficos() {
  return (
    <Secao
      id="graficos"
      titulo="Gráficos"
      descricao="SVG e CSS próprios, sem biblioteca. Server Components; só barras por dia, ranking tocável e matriz rodam no cliente. Valores do protótipo."
    >
      {/* 1. AnelMeta */}
      <Bloco titulo="AnelMeta">
        <Amostra legenda="Setores: 96 no celular, 120 no tablet em pé, 128 a partir de 1280 · 28%, 143% (anel cheio, sem 2ª volta) e 0% (só o trilho)">
          {SETORES_ANEL.map((s) => (
            <AnelMeta
              key={s.id}
              pct={s.pct}
              cor={COR_SETOR[s.id]}
              legenda="da meta"
              rotulo={`${s.nome}: ${s.feito} de 270, ${s.pct}% da meta`}
              className="size-[96px] tablet:size-[120px] posto:size-[128px]"
            />
          ))}
        </Amostra>
        <Amostra legenda="Montagem: 180 abaixo de 1280, 236 a partir de 1280 · trilho e miolo próprios">
          <div
            className="flex min-w-0 justify-center rounded-22 border border-setor-mon-borda bg-setor-mon-painel p-5"
            style={{ "--setor": cores.setor.mon.DEFAULT } as CSSProperties}
          >
            <AnelMeta
              pct={57}
              trilho={cores.setor.mon.fundo}
              espessura={0.077}
              rotulo="57% da meta de 270 placas: 153 montadas"
              className="size-[180px] posto:size-[236px]"
              centro={
                <>
                  <span className="font-cond text-[length:max(14px,27cqw)] font-extrabold leading-none">153</span>
                  <span className="text-16 font-semibold text-texto-apoio posto:text-18">de 270 · 57%</span>
                </>
              }
            />
          </div>
        </Amostra>
        <Amostra legenda="RH · Agora: 52 no celular, 72 no tablet, 100 a partir de 1200 · Teste mostra a aprovação (86,3%)">
          <AnelMeta pct={28} cor={COR_SETOR.inj} rotulo="Injetora: 76 de 270, 28% da meta" className="size-[52px] tablet:size-[72px] pc:size-[100px]" />
          <AnelMeta pct={143} cor={COR_SETOR.mon} rotulo="Montagem: 386 de 270, 143% da meta" className="size-[52px] tablet:size-[72px] pc:size-[100px]" />
          <AnelMeta
            pct={86.3}
            casas={1}
            cor={COR_SETOR.tes}
            rotulo="Teste: aprovação de 86,3%"
            className="size-[52px] tablet:size-[72px] pc:size-[100px]"
          />
        </Amostra>
      </Bloco>

      {/* 2. BarraProgresso */}
      <Bloco titulo="BarraProgresso">
        <Amostra legenda="Alturas 6, 8, 10 e 16" className="flex-col items-stretch">
          <BarraProgresso pct={28} altura={6} cor="bg-setor-inj" rotulo="Injetora: 76 de 270, 28% da meta" />
          <BarraProgresso pct={65} altura={8} cor={COR_SETOR.mon} rotulo="Montagem: 65% da meta" />
          <BarraProgresso pct={143} altura={10} cor="bg-boa" rotulo="Teste: 386 de 270, 143% da meta" />
          <BarraProgresso pct={0} altura={16} rotulo="Sem produção hoje, 0% da meta" />
        </Amostra>
      </Bloco>

      {/* 3. BarraMeta */}
      <Bloco titulo="BarraMeta · Metas do mês" extra={<LegendaBarraMeta esperadoPct={24} />}>
        <div className="grid min-w-0 grid-cols-1 gap-3 pc:grid-cols-3">
          {METAS.map((m) => (
            <div key={m.id} className="flex min-w-0 flex-col gap-2 rounded-14 border border-fundo-trilho bg-fundo p-3 tablet:gap-[10px] tablet:px-4 tablet:pb-4 tablet:pt-[14px]">
              <span className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-17 font-bold">
                  <i aria-hidden="true" className="inline-block size-2.5 rounded-3" style={{ background: m.cor }} />
                  {m.nome}
                </span>
                <span className="text-14 font-bold text-boa-claro">{m.pct >= 24 ? "à frente" : "atrás"}</span>
              </span>
              <span className="flex flex-wrap items-baseline gap-x-[14px] gap-y-1">
                <b className="font-cond text-44 font-extrabold leading-none tablet:text-48 pc:text-56">{m.pct}%</b>
                <span className="whitespace-nowrap text-16 text-texto-apoio">
                  <b className="font-cond text-24 font-extrabold text-texto">{formatarNumero(m.feito)}</b> / 5.670
                </span>
              </span>
              <BarraMeta
                pct={m.pct}
                esperadoPct={24}
                projecaoPct={m.projecao}
                cor={m.cor}
                rotulo={`${m.nome}: ${formatarNumero(m.feito)} de 5.670, ${m.pct}% da meta do mês; esperado até ontem 24%; faz ${m.faz} por dia, precisa ${m.precisa}; no ritmo atual fecha em ${formatarNumero(m.fim)}.`}
              />
              <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-14 text-texto-apoio">
                <span>
                  faz <b className="font-cond text-20 font-extrabold text-texto">{m.faz}</b> · precisa{" "}
                  <b className="font-cond text-20 font-extrabold text-texto">{m.precisa}</b> /dia
                </span>
                <span className="font-bold text-boa-claro">
                  fecha em <b className="font-cond text-20 font-extrabold text-texto">{formatarNumero(m.fim)}</b>
                </span>
              </span>
            </div>
          ))}
        </div>
        <Amostra legenda="Atrás e sem fechar a meta: 18% feito, esperado 24%, projeção 72% (pontilhado âmbar, sem seta)" className="block">
          <BarraMeta pct={18} esperadoPct={24} projecaoPct={72} cor={COR_SETOR.tes} rotulo="Exemplo: 18% da meta do mês; esperado até ontem 24%; no ritmo atual fecha em 72%." />
        </Amostra>
      </Bloco>

      {/* 4. BarraDividida */}
      <Bloco titulo="BarraDividida · Eficiência e tempo">
        <div className="grid min-w-0 grid-cols-2 gap-[10px] tablet:gap-3 pc:grid-cols-3">
          {EFICIENCIA.map((e) => (
            <div key={e.titulo} className="flex min-w-0 flex-col gap-2 rounded-14 border border-fundo-trilho bg-fundo p-3 tablet:px-4 tablet:py-[14px]">
              <span className="text-14 font-bold text-texto-apoio">{e.titulo}</span>
              <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                <b className={`font-cond text-28 font-extrabold leading-none tablet:text-36 ${e.cor}`}>{e.valor}</b>
                {e.unidade && <span className="text-15 text-texto-apoio">{e.unidade}</span>}
              </span>
              <BarraDividida altura={16} partes={e.partes} rotulo={e.rotulo} />
            </div>
          ))}
        </div>
        <Amostra legenda="Agora · tempo do setor: ativo × parado × refeição (altura 10)" className="block">
          <BarraDividida
            rotulo="Tempo de hoje: ativo 2h33, parado 12min, refeição 15min"
            partes={[
              { valor: 153, texto: "2h33", rotulo: "ativo", cor: cores.boa.DEFAULT },
              { valor: 12, texto: "12min", rotulo: "parado", cor: cores.atencao.DEFAULT },
              { valor: 15, texto: "15min", rotulo: "refeição", cor: fundoDaPausa("refeicao") },
            ]}
          />
        </Amostra>
      </Bloco>

      {/* 5. BarrasHorizontais */}
      <Bloco titulo="BarrasHorizontais · ranking">
        <Amostra legenda="Composição por medida: 62·barra·50·84 no celular, 76·barra·56·92 do tablet para cima" className="block">
          <BarrasHorizontais
            rotulo="Composição por medida, 3.136 placas"
            linhas={[
              { id: "3", nome: "3 m", valor: 2343, extra: "170 · 6,8%", tomExtra: "perda" },
              { id: "4", nome: "4 m", valor: 407, extra: "22 · 5,1%", tomExtra: "perda" },
              { id: "2", nome: "2 m", valor: 386, extra: "30 · 7,2%", tomExtra: "perda" },
              { id: "5", nome: "5 m", valor: 0, extra: "sem produção" },
            ]}
          />
        </Amostra>
        <Amostra legenda="Agora · Montagem por operadora (72·barra·44)" className="block">
          <BarrasHorizontais
            arranjo="operadoras"
            rotulo="Montagem por operadora"
            linhas={[
              { id: "maiara", nome: "Maiara", valor: 766, cor: COR_SETOR.mon },
              { id: "helena", nome: "Helena", valor: 413, cor: COR_SETOR.mon },
              { id: "maria", nome: "Maria", valor: 364, cor: COR_SETOR.mon },
              { id: "daniel", nome: "Daniel", valor: 153, cor: COR_SETOR.mon, extra: "sem mesa" },
            ]}
          />
        </Amostra>
        <Amostra legenda="Pausas · tempo parado por motivo, tocável: 180·barra·64·76 do tablet para cima, 2 linhas no celular" className="block">
          <DemoPausas />
        </Amostra>
      </Bloco>

      {/* 6 e 7. BarrasPorDia + LinhaTendencia */}
      <Bloco titulo="BarrasPorDia + LinhaTendencia · Por dia">
        <Amostra legenda="Toque num dia: 801 · 695 · 565 · 415 · 660 com meta 540 e média 627 (só 415 abaixo da meta); perdas 4,1% → 10,0%" className="block">
          <DemoPorDia />
        </Amostra>
      </Bloco>
      <Bloco titulo="BarrasPorDia · Pacotes por dia (só leitura)" extra={<span className="text-14 text-texto-apoio">144 em 7 dias</span>}>
        <Amostra legenda="Altura 180 (170 no celular), margem 84 (58); hoje listrado e parcial" className="block">
          <BarrasPorDia
            porte="pedidos"
            rotulo="Pacotes finalizados por dia"
            unidade="pacotes"
            cor={COR_SETOR.tes}
            teto={40}
            linhas={[{ tipo: "media", valor: 28.8, texto: "média 28,8" }]}
            dias={[
              { id: "0311", dia: "03/11", semana: "ter", valor: 36 },
              { id: "0411", dia: "04/11", semana: "qua", valor: 33 },
              { id: "0511", dia: "05/11", semana: "qui", valor: 25 },
              { id: "0611", dia: "06/11", semana: "sex", valor: 23 },
              { id: "0911", dia: "09/11", semana: "seg", valor: 27 },
              { id: "1011", dia: "10/11", semana: "hoje", valor: 12, hoje: true, rotulo: "Hoje, 10/11: 12 pacotes até 09:45, parcial" },
            ]}
          />
        </Amostra>
      </Bloco>

      {/* 8. ColunaNivel */}
      <Bloco titulo="ColunaNivel · Estoque por medida" extra={<LegendaNivel />}>
        <Amostra legenda="Protótipo: só 3 m tem número (384 pacotes). Colunas com eixo do tablet para cima; barras horizontais no celular" className="block">
          <ColunaNivel
            rotulo="Estoque por medida, em pacotes"
            unidade="pacotes"
            teto={500}
            itens={[
              { id: "2", nome: "2 m", apoio: "1 m²", valor: null, situacao: "sem-dados" },
              { id: "3", nome: "3 m", apoio: "1,5 m²", valor: 384, situacao: "ok" },
              { id: "4", nome: "4 m", apoio: "2 m²", valor: null, situacao: "sem-dados" },
              { id: "5", nome: "5 m", apoio: "2,5 m²", valor: null, situacao: "sem-dados" },
            ]}
          />
        </Amostra>
        <Amostra legenda="Com mínimo (tracejado) e reservado (topo escuro) · valores de teste" className="block">
          <ColunaNivel
            rotulo="Estoque por medida com mínimo e reservado, em pacotes"
            unidade="pacotes"
            teto={500}
            selecionada="3"
            itens={[
              { id: "2", nome: "2 m", apoio: "1 m²", valor: 120, minimo: 150, situacao: "baixa" },
              { id: "3", nome: "3 m", apoio: "1,5 m²", valor: 384, reservado: 100, minimo: 150, situacao: "ok" },
              { id: "4", nome: "4 m", apoio: "2 m²", valor: 220, reservado: 40, minimo: 100, situacao: "ok" },
              { id: "5", nome: "5 m", apoio: "2,5 m²", valor: null, situacao: "sem-dados" },
            ]}
          />
        </Amostra>
      </Bloco>

      {/* 9. MatrizDiaSetor */}
      <Bloco titulo="MatrizDiaSetor · Registros">
        <Amostra legenda="Setor × dia do tablet para cima (128 px + 5 colunas; 170 no PC); invertida no celular (58 px + 3 colunas)" className="block">
          <DemoMatriz />
        </Amostra>
      </Bloco>

      {/* 10. TrilhasDoDia */}
      <Bloco titulo="TrilhasDoDia · Linha do tempo · hoje" extra={<span className="text-14 text-texto-apoio">07:00 até agora</span>}>
        <TrilhasDoDia
          rotulo="Hoje"
          inicio="07:00"
          fim="09:49"
          trilhas={[
            {
              id: "inj",
              nome: "Injetora",
              cor: COR_SETOR.inj,
              blocos: [
                { inicio: "07:52", fim: "08:05", tom: "sem" },
                { inicio: "08:12", fim: "08:31", tom: "manutencao" },
              ],
            },
            {
              id: "mon",
              nome: "Montagem",
              cor: COR_SETOR.mon,
              blocos: [
                { inicio: "08:40", fim: "08:58", tom: "material" },
                { inicio: "09:00", fim: "09:15", tom: "refeicao" },
              ],
            },
            {
              id: "tes",
              nome: "Teste & Embalagem",
              cor: COR_SETOR.tes,
              blocos: [
                { inicio: "07:30", fim: "07:42", tom: "troca" },
                { inicio: "08:20", fim: "08:44", tom: "manutencao" },
                { inicio: "09:45", fim: null, tom: "refeicao" },
              ],
            },
          ]}
        />
      </Bloco>

      {/* 11. EtapasPedido */}
      <Bloco titulo="EtapasPedido · OP-00015">
        <div className="rounded-14 bg-nav p-4">
          <EtapasPedido
            etapas={[
              { nome: "Criada", texto: "[data]", estado: "feita" },
              { nome: "Estoque reservado", texto: "separado para esta OP", estado: "feita" },
              { nome: "Pacotes atendidos", texto: "100 de 100", estado: "cumprida" },
              { nome: "Expedição", texto: "não registrada · [data]", estado: "pendente" },
            ]}
          />
        </div>
      </Bloco>
    </Secao>
  );
}
