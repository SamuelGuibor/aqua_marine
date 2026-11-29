"use client";

import clsx from "clsx";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";

import { Botao, CampoTexto, Icone, Selecao } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { CabecalhoTela } from "@/components/casca/CabecalhoTela";
import { estiloDoSetor } from "@/components/casca/cores";
import { type ColunaTabela, TabelaCartoes } from "@/components/dados/TabelaCartoes";
import { Sobreposicao } from "@/components/sobreposicao";
import type { EstadoDoSetor, MesaDoSetor, OperadoraDoSetor } from "@/lib/consultas/setor";
import { rotuloMedida } from "@/lib/dominio/medidas";
import { mesaAtiva } from "@/lib/dominio/montagem";
import { formatarHora, formatarNumero, plural } from "@/lib/formatar";

import { type ErroDaAcao, type ResultadoAcao, textoDeMesas, textoDoAlerta, textoDoErro } from "./montagem";

// Painel de Mesas da Montagem (SCRUM-53) e a gaveta de Operadoras (SCRUM-55), quadros Tela-Mesas-*. Vista pura:
// recebe o estado do setor e as ações (a página liga ao servidor; a galeria, a um estado local). Casca "miolo que
// rola": do tablet para cima o cabeçalho e o rodapé ficam parados e só a lista rola; no celular, a página inteira.
// A lista é a TabelaCartoes: tabela de 7 colunas a partir de 1280, cartão de 2 linhas no tablet em pé, cartão de
// 4 linhas no celular. Trocar operadora ou tamanho grava na hora; a seleção mostra o valor novo enquanto grava.
// A gaveta abre por `?operadoras=1` e a caixa do lápis por `?mesa=<n>` (quem liga a URL é a página).

export type AcoesMesas = {
  trocarOperadora: (mesaId: string, operadoraId: string | null) => Promise<ResultadoAcao>;
  trocarMedida: (mesaId: string, medidaId: number | null) => Promise<ResultadoAcao>;
  /** `−1` na mesa (vai pelo sync, como o da Montagem). */
  tirarUma: (mesa: MesaDoSetor) => void;
  /** Grava o total de hoje da mesa (a diferença vira ajuste) com o motivo. */
  corrigir: (mesaId: string, quantidade: number, motivo: string) => Promise<ResultadoAcao>;
  adicionarMesa: () => Promise<ResultadoAcao>;
  criarOperadora: (nome: string) => Promise<ResultadoAcao>;
  removerOperadora: (operadoraId: string) => Promise<ResultadoAcao>;
};

export type VistaMesasProps = {
  /** `null` até a primeira leitura (ou se ela falhou). */
  estado: EstadoDoSetor | null;
  /** A leitura falhou e não há dados. */
  erro?: boolean;
  /** Sessão de RH/Admin sem tablet da Montagem: vê tudo, não muda nada. */
  somenteLeitura?: boolean;
  /** Sem rede: seleções, −1, lápis, adicionar mesa, adicionar operadora e lixeira desabilitados. */
  semConexao?: boolean;
  acoes: AcoesMesas;
  operadorasAberta: boolean;
  aoAbrirOperadoras: () => void;
  aoFecharOperadoras: () => void;
  /** Número da mesa com a caixa do lápis aberta. */
  mesaEmCorrecao: number | null;
  aoAbrirCorrecao: (numero: number) => void;
  aoFecharCorrecao: () => void;
  /** Recusa do servidor para o `−1`, já em texto. */
  rejeicao?: string | null;
  /** Galeria: id da operadora com a confirmação "Remover …?" já aberta na gaveta. */
  removendoOperadoraInicial?: string | null;
  /** Galeria: o campo "Nova operadora" já preenchido, com o erro embaixo. */
  novaOperadoraInicial?: { nome: string; erro?: ErroDaAcao };
};

/** O que a galeria guarda por estado (as ações e as aberturas a galeria monta). */
export type ExemploMesas = Pick<
  VistaMesasProps,
  "estado" | "somenteLeitura" | "semConexao" | "removendoOperadoraInicial" | "novaOperadoraInicial"
> & {
  operadorasAberta?: boolean;
  mesaEmCorrecao?: number | null;
};

const HREF_MONTAGEM = "/fabrica/montagem";
const TITULO_CLASSE = "text-22 tablet:text-26 posto:text-30";

/** Escolha feita na seleção: aparece na hora e some quando a leitura nova chega (ou se a gravação falhar). */
type Escolha = { operadoraId?: string | null; medidaId?: number | null; feito: boolean; versao: string | null };

/** Chaves das ações em curso: o botão fica desabilitado e o segundo toque não faz nada. */
function useEmCurso() {
  const [ocupados, setOcupados] = useState<ReadonlySet<string>>(() => new Set());
  const guarda = useRef(new Set<string>());
  async function rodar<T>(chave: string, acao: () => Promise<T>): Promise<T | undefined> {
    if (guarda.current.has(chave)) return undefined;
    guarda.current.add(chave);
    setOcupados(new Set(guarda.current));
    try {
      return await acao();
    } finally {
      guarda.current.delete(chave);
      setOcupados(new Set(guarda.current));
    }
  }
  return { ocupado: (chave: string) => ocupados.has(chave), rodar };
}

export function VistaMesas({
  estado,
  erro,
  somenteLeitura = false,
  semConexao = false,
  acoes,
  operadorasAberta,
  aoAbrirOperadoras,
  aoFecharOperadoras,
  mesaEmCorrecao,
  aoAbrirCorrecao,
  aoFecharCorrecao,
  rejeicao,
  removendoOperadoraInicial = null,
  novaOperadoraInicial,
}: VistaMesasProps) {
  const { ocupado, rodar } = useEmCurso();
  const [escolhas, setEscolhas] = useState<Record<string, Escolha>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const versaoAtual = useRef<string | null>(estado?.versao ?? null);
  useEffect(() => {
    versaoAtual.current = estado?.versao ?? null;
  }, [estado?.versao]);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 6_000);
    return () => clearTimeout(t);
  }, [aviso]);

  const bloqueado = somenteLeitura || semConexao;
  const operadoras = estado?.operadoras ?? [];
  const medidas = estado?.config.medidas ?? [];
  const nomeDe = new Map(operadoras.map((o) => [o.id, o.nome]));

  // A mesa como a tela mostra: com a escolha ainda não lida por cima.
  const mesas: MesaDoSetor[] = (estado?.mesas ?? []).map((m) => {
    const e = escolhas[m.id];
    if (!e || (e.feito && e.versao !== estado?.versao)) return m;
    const operadoraId = e.operadoraId !== undefined ? e.operadoraId : m.operadoraId;
    return {
      ...m,
      operadoraId,
      operadoraNome: operadoraId ? (nomeDe.get(operadoraId) ?? m.operadoraNome) : null,
      medidaId: e.medidaId !== undefined ? e.medidaId : m.medidaId,
    };
  });

  async function escolher(mesa: MesaDoSetor, mudanca: Pick<Escolha, "operadoraId" | "medidaId">) {
    const campo = mudanca.operadoraId !== undefined ? "op" : "tam";
    setEscolhas((atual) => ({ ...atual, [mesa.id]: { ...atual[mesa.id], ...mudanca, feito: false, versao: null } }));
    const r = await rodar(`${campo}:${mesa.id}`, () =>
      mudanca.operadoraId !== undefined
        ? acoes.trocarOperadora(mesa.id, mudanca.operadoraId)
        : acoes.trocarMedida(mesa.id, mudanca.medidaId ?? null),
    );
    if (!r) return;
    if (r.ok) {
      setEscolhas((atual) => ({ ...atual, [mesa.id]: { ...atual[mesa.id], feito: true, versao: versaoAtual.current } }));
    } else {
      setEscolhas((atual) => {
        const resto = { ...atual };
        delete resto[mesa.id];
        return resto;
      });
      setAviso(textoDoErro(r.erro));
    }
  }

  async function adicionarMesa() {
    const r = await rodar("mesa.criar", acoes.adicionarMesa);
    if (r && !r.ok) setAviso(textoDoErro(r.erro));
  }

  const total = estado?.totais.valor ?? 0;
  const titulo = estado ? `Total hoje: ${plural(total, "placa")} · ${plural(mesas.length, "mesa")}` : "Total hoje: —";
  const alerta = textoDoAlerta(mesas);
  const avisoVisivel = aviso ?? rejeicao ?? null;
  const emCorrecao = mesaEmCorrecao === null ? undefined : mesas.find((m) => m.numero === mesaEmCorrecao);

  const colunas: ColunaTabela<MesaDoSetor>[] = [
    {
      chave: "mesa",
      titulo: "Mesa",
      // 96 px no quadro, com "configurar" em 13 px; com o mínimo de 14 px a coluna precisa de 112.
      largura: "112px",
      rotuloNoCartao: false,
      celula: (m) => {
        const ativa = mesaAtiva(m);
        return (
          <span className="flex items-center gap-2.5 tablet:flex-col tablet:items-start tablet:gap-1 posto:flex-row posto:items-center posto:gap-2">
            <span className="inline-flex size-[38px] flex-none items-center justify-center rounded-full bg-azulejo-botao font-cond text-20 font-extrabold leading-none">
              {m.numero}
            </span>
            <span className={clsx("text-14 font-semibold leading-tight", ativa ? "text-boa-claro" : "text-atencao-claro")}>
              {ativa ? "ativa" : "configurar"}
            </span>
          </span>
        );
      },
    },
    {
      chave: "operadora",
      titulo: "Operadora",
      classeCelula: ESTICA,
      celula: (m) => (
        <Selecao
          aria-label={`Operadora da mesa ${m.numero}`}
          value={m.operadoraId ?? ""}
          onChange={(e) => void escolher(m, { operadoraId: e.target.value || null })}
          disabled={bloqueado || ocupado(`op:${m.id}`)}
          altura={52}
          texto={16}
          className="w-full"
          classeCaixa={clsx(
            "!h-[50px] !pl-3 !pr-10 tablet:text-18",
            m.operadoraId === null && "!border-atencao-borda-forte",
          )}
        >
          {operadoras.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nome}
            </option>
          ))}
          <option value="">— nenhuma —</option>
        </Selecao>
      ),
    },
    {
      chave: "tamanho",
      titulo: "Tamanho da placa",
      classeCelula: ESTICA,
      celula: (m) => (
        <Selecao
          aria-label={`Tamanho da mesa ${m.numero}`}
          value={m.medidaId === null ? "" : String(m.medidaId)}
          onChange={(e) => void escolher(m, { medidaId: e.target.value ? Number(e.target.value) : null })}
          disabled={bloqueado || ocupado(`tam:${m.id}`)}
          altura={52}
          texto={16}
          className="w-full"
          classeCaixa={clsx("!h-[50px] !pl-3 !pr-10 tablet:text-18", m.medidaId === null && "!border-atencao-borda-forte")}
        >
          {medidas.map((md) => (
            <option key={md.id} value={md.id}>
              {rotuloMedida(md.comprimentoM)}
            </option>
          ))}
          <option value="">— nenhum —</option>
        </Selecao>
      ),
    },
    {
      chave: "esp",
      titulo: "Botão ESP32",
      largura: "170px",
      rotuloNoCartao: false,
      celula: (m) => (
        <span className="flex flex-col gap-0.5 text-15 leading-tight">
          <span className={clsx("inline-flex items-center gap-1.5 font-semibold", m.temBotao ? "text-boa-claro" : "text-texto-apoio")}>
            <span aria-hidden="true" className={clsx("size-2 flex-none rounded-full", m.temBotao ? "bg-boa" : "bg-texto-icone-fraco")} />
            {m.temBotao ? "Vinculado" : "Sem botão"}
          </span>
          <span className="text-14 text-texto-apoio">
            {m.temBotao ? (m.botaoPorta === null ? "sem porta" : `porta ${m.botaoPorta}`) : "sem token"}
          </span>
        </span>
      ),
    },
    {
      chave: "placas",
      titulo: "Placas hoje",
      largura: "104px",
      rotuloNoCartao: false,
      alinharCartao: "fim",
      alinharTabela: "fim",
      // Celular à direita, tablet em pé à esquerda, tabela à direita.
      classeCelula:
        "tablet:!items-start tablet:!justify-self-start tablet:!text-left posto:!items-end posto:!justify-self-end posto:!text-right",
      celula: (m) => (
        <span className="flex flex-col gap-0.5">
          <b className="font-cond text-34 font-extrabold leading-none">{formatarNumero(m.quantidade)}</b>
          <span aria-hidden="true" className="text-14 text-texto-apoio posto:hidden">
            placas hoje
          </span>
        </span>
      ),
    },
    {
      chave: "pulso",
      titulo: "Último pulso",
      largura: "110px",
      celula: (m) => (
        <span className="text-16 tabular-nums text-texto-2">{m.ultimoEm ? formatarHora(m.ultimoEm, true) : "—"}</span>
      ),
    },
    {
      chave: "corrigir",
      titulo: "Corrigir",
      largura: "128px",
      rotuloNoCartao: false,
      alinharCartao: "fim",
      alinharTabela: "fim",
      celula: (m) => (
        <span className="inline-flex gap-2">
          <button
            type="button"
            aria-label={`Remover uma placa da mesa ${m.numero}`}
            disabled={bloqueado || m.quantidade <= 0 || !mesaAtiva(m)}
            onClick={() => acoes.tirarUma(m)}
            className={BOTAO_CORRIGIR}
          >
            −1
          </button>
          <button
            type="button"
            aria-label={`Corrigir quantidade da mesa ${m.numero}`}
            aria-haspopup="dialog"
            disabled={bloqueado}
            onClick={() => aoAbrirCorrecao(m.numero)}
            className={BOTAO_CORRIGIR}
          >
            <Icone nome="editar" tamanho={20} />
          </button>
        </span>
      ),
    },
  ];

  return (
    <div className="casca-rola bg-fundo text-texto" style={estiloDoSetor("mon")}>
      <CabecalhoTela
        hrefVoltar={HREF_MONTAGEM}
        rotuloVoltar="Voltar para a Montagem"
        sobretitulo={{ setor: "mon", texto: "Painel de mesas" }}
        titulo={titulo}
        classeTitulo={TITULO_CLASSE}
        tamanhoLogo={52}
        className="px-4 posto:px-7"
        acoes={
          <>
            <IndicadorAoVivo semConexao={semConexao} />
            <Botao
              variante="secundario"
              altura={52}
              texto={17}
              icone="pessoas"
              aria-haspopup="dialog"
              onClick={aoAbrirOperadoras}
              className="ml-auto tablet:ml-0"
            >
              Operadoras
            </Botao>
          </>
        }
      />

      {/* relative: o texto só para leitor de tela (sr-only, absoluto) fica preso no miolo e não faz a página rolar. */}
      <main className="casca-rola-miolo relative flex flex-col gap-3 p-3 tablet:px-6 tablet:py-4 posto:px-7">
        {alerta && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-12 border border-atencao-borda bg-atencao-fundo px-4 py-3 text-15 font-semibold leading-snug text-atencao-claro-2 tablet:text-16"
          >
            <Icone nome="alerta" tamanho={22} className="flex-none" />
            {alerta}
          </div>
        )}
        {avisoVisivel && (
          <p role="alert" className="rounded-12 border border-perda-borda bg-perda-fundo px-4 py-3 text-15 font-semibold text-perda-claro">
            {avisoVisivel}
          </p>
        )}
        {estado ? (
          <TabelaCartoes
            rotulo="Mesas"
            forma="cartoes"
            corte="posto"
            linhas={mesas}
            chaveDaLinha={(m) => m.id}
            colunas={colunas}
            intermediario={{
              corte: "tablet",
              colunas: "120px minmax(0,1fr) minmax(0,1fr) auto",
              areas: ["mesa operadora tamanho tamanho", "placas esp pulso corrigir"],
            }}
            cartao={{
              colunas: "minmax(0,1fr) minmax(0,1fr)",
              areas: ["mesa corrigir", "operadora tamanho", "esp placas", "pulso placas"],
            }}
            classeDaLinha={(m) =>
              mesaAtiva(m) ? undefined : "!border-atencao-borda !bg-atencao-fundo-linha posto:!border-transparent"
            }
            vazio="Nenhuma mesa cadastrada. Toque em “+ Adicionar mesa”."
            className="posto:[&>div]:rounded-18"
          />
        ) : (
          <div
            role={erro ? "alert" : "status"}
            className="flex min-h-[160px] items-center justify-center rounded-16 border border-dashed border-borda-forte px-4 text-center text-17 font-semibold text-texto-apoio"
          >
            {erro ? "Não foi possível ler as mesas. Tentando de novo…" : "Carregando as mesas…"}
          </div>
        )}
      </main>

      <footer className="flex flex-col gap-3 border-t border-borda-nav px-4 pb-5 pt-3.5 tablet:min-h-[80px] tablet:flex-row tablet:items-center tablet:gap-5 tablet:px-6 tablet:py-3.5 posto:px-7">
        <Botao
          variante="tracejado"
          altura={52}
          texto={17}
          onClick={() => void adicionarMesa()}
          disabled={bloqueado || !estado}
          carregando={ocupado("mesa.criar")}
          className="tablet:flex-none"
        >
          + Adicionar mesa
        </Botao>
        <p className="order-first text-center text-15 leading-snug text-texto-apoio tablet:order-none tablet:min-w-0 tablet:flex-1">
          Mudanças salvam na hora e valem para os próximos apertos. O que já foi contado não muda.
        </p>
        <Botao href={HREF_MONTAGEM} altura={52} texto={17} className="tablet:flex-none">
          Voltar para a Montagem
        </Botao>
      </footer>

      <Sobreposicao
        aberta={operadorasAberta}
        aoFechar={aoFecharOperadoras}
        titulo="Operadoras"
        forma="painel"
        largura={400}
        veu="gaveta"
        rotuloVoltar="Mesas"
        classeCorpo="tablet:pt-4"
        rodape={
          <NovaOperadora
            operadoras={operadoras}
            desabilitado={bloqueado || !estado}
            aoCriar={(nome) => rodar("operadora.criar", () => acoes.criarOperadora(nome))}
            inicial={novaOperadoraInicial}
          />
        }
      >
        <ListaOperadoras
          operadoras={operadoras}
          mesas={mesas}
          confirmandoInicial={removendoOperadoraInicial}
          desabilitado={bloqueado}
          ocupado={ocupado}
          aoRemover={(id) => rodar(`remover:${id}`, () => acoes.removerOperadora(id))}
        />
      </Sobreposicao>

      <Sobreposicao
        aberta={emCorrecao !== undefined}
        aoFechar={aoFecharCorrecao}
        titulo={emCorrecao ? `Corrigir a mesa ${emCorrecao.numero}` : "Corrigir"}
        icone="editar"
        forma={{ celular: "folha", tablet: "caixa" }}
        largura={440}
        fechaFora={false}
      >
        {emCorrecao && (
          <FormularioCorrecao
            key={emCorrecao.id}
            mesa={emCorrecao}
            desabilitado={bloqueado}
            aoCancelar={aoFecharCorrecao}
            aoSalvar={async (quantidade, motivo) => {
              const r = await rodar(`corrigir:${emCorrecao.id}`, () => acoes.corrigir(emCorrecao.id, quantidade, motivo));
              if (r?.ok) aoFecharCorrecao();
              return r;
            }}
          />
        )}
      </Sobreposicao>
    </div>
  );
}

/** A seleção ocupa a coluna inteira (a célula da tabela encolhe para o conteúdo por padrão). */
const ESTICA = "!items-stretch !justify-self-stretch";

const BOTAO_CORRIGIR = clsx(
  "inline-flex h-12 w-[52px] flex-none items-center justify-center rounded-10 border border-borda-controle bg-azulejo-botao text-18 font-bold leading-none text-texto",
  EFEITO_TOQUE,
);

function IndicadorAoVivo({ semConexao }: { semConexao: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-15 text-texto-apoio">
      <span aria-hidden="true" className={clsx("size-2 flex-none rounded-full", semConexao ? "bg-atencao" : "bg-boa")} />
      {semConexao ? "sem conexão" : "atualiza sozinho"}
    </span>
  );
}

/** Lista da gaveta: nome, mesas e lixeira; a lixeira pede confirmação na própria linha. */
function ListaOperadoras({
  operadoras,
  mesas,
  confirmandoInicial = null,
  desabilitado,
  ocupado,
  aoRemover,
}: {
  operadoras: readonly OperadoraDoSetor[];
  mesas: readonly MesaDoSetor[];
  confirmandoInicial?: string | null;
  desabilitado: boolean;
  ocupado: (chave: string) => boolean;
  aoRemover: (operadoraId: string) => Promise<ResultadoAcao | undefined>;
}) {
  const [confirmando, setConfirmando] = useState<string | null>(confirmandoInicial);
  const [erro, setErro] = useState<string | null>(null);

  if (operadoras.length === 0) {
    return <p className="py-6 text-center text-17 text-texto-apoio">Nenhuma operadora cadastrada</p>;
  }

  return (
    <>
      {erro && (
        <p role="alert" className="mb-3 text-15 font-semibold text-perda-claro">
          {erro}
        </p>
      )}
      <ul aria-label="Operadoras ativas" className="flex flex-col gap-3">
        {operadoras.map((o) => {
          const numeros = mesas.filter((m) => m.operadoraId === o.id).map((m) => m.numero);
          const removendo = ocupado(`remover:${o.id}`);
          return (
            <li key={o.id} className="flex min-h-[64px] items-center justify-between gap-3 rounded-12 bg-fundo py-2 pl-4 pr-2">
              {confirmando === o.id ? (
                <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-17 font-semibold">Remover {o.nome}?</span>
                  <span className="flex gap-2">
                    <Botao variante="contorno" altura={48} onClick={() => setConfirmando(null)} disabled={removendo}>
                      Cancelar
                    </Botao>
                    <Botao
                      variante="perigo"
                      altura={48}
                      carregando={removendo}
                      disabled={desabilitado}
                      onClick={async () => {
                        const r = await aoRemover(o.id);
                        if (!r) return;
                        setConfirmando(null);
                        setErro(r.ok ? null : textoDoErro(r.erro));
                      }}
                    >
                      Remover
                    </Botao>
                  </span>
                </div>
              ) : (
                <>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-18 font-semibold">{o.nome}</span>
                    <span className="text-14 text-texto-apoio">{textoDeMesas(numeros)}</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Remover ${o.nome}`}
                    disabled={desabilitado}
                    onClick={() => setConfirmando(o.id)}
                    className={clsx(
                      "inline-flex size-12 flex-none items-center justify-center rounded-10 text-texto-apoio",
                      EFEITO_TOQUE,
                    )}
                  >
                    <Icone nome="lixeira" tamanho={22} />
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Pé da gaveta: "Nova operadora", campo e "Adicionar". Nome vazio não cria; repetido mostra o erro embaixo. */
function NovaOperadora({
  operadoras,
  desabilitado,
  aoCriar,
  inicial,
}: {
  operadoras: readonly OperadoraDoSetor[];
  desabilitado: boolean;
  aoCriar: (nome: string) => Promise<ResultadoAcao | undefined>;
  /** Galeria: nome já digitado e o erro de um envio anterior. */
  inicial?: { nome: string; erro?: ErroDaAcao };
}) {
  const id = useId();
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [erro, setErro] = useState<string | null>(inicial?.erro ? textoDoErro(inicial.erro) : null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const limpo = nome.trim();
    if (!limpo || enviando) return;
    const igual = (a: string) => a.toLocaleLowerCase("pt-BR") === limpo.toLocaleLowerCase("pt-BR");
    if (operadoras.some((o) => igual(o.nome))) {
      setErro(textoDoErro("nome_repetido"));
      return;
    }
    setEnviando(true);
    const r = await aoCriar(limpo);
    setEnviando(false);
    if (!r) return;
    if (r.ok) {
      setNome("");
      setErro(null);
    } else {
      setErro(textoDoErro(r.erro));
    }
  }

  return (
    <form onSubmit={enviar} className="flex w-full flex-col gap-2">
      <label htmlFor={id} className="text-16 font-semibold">
        Nova operadora
      </label>
      <div className="flex items-start gap-2">
        <CampoTexto
          id={id}
          value={nome}
          onChange={(e) => {
            setNome(e.target.value);
            setErro(null);
          }}
          placeholder="Nome"
          autoComplete="off"
          maxLength={80}
          altura={56}
          texto={18}
          erro={erro}
          disabled={desabilitado}
          className="min-w-0 flex-1"
        />
        <Botao type="submit" altura={56} texto={17} disabled={desabilitado || !nome.trim()} carregando={enviando}>
          Adicionar
        </Botao>
      </div>
    </form>
  );
}

/** Caixa do lápis: total de hoje da mesa e motivo obrigatório; salvar grava a diferença como correção. */
function FormularioCorrecao({
  mesa,
  desabilitado,
  aoCancelar,
  aoSalvar,
}: {
  mesa: MesaDoSetor;
  desabilitado: boolean;
  aoCancelar: () => void;
  aoSalvar: (quantidade: number, motivo: string) => Promise<ResultadoAcao | undefined>;
}) {
  const [quantidade, setQuantidade] = useState(String(mesa.quantidade));
  const [motivo, setMotivo] = useState("");
  const [erroQtd, setErroQtd] = useState<string | null>(null);
  const [erroMotivo, setErroMotivo] = useState<string | null>(null);
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const texto = quantidade.trim();
    const n = /^\d+$/.test(texto) ? Number(texto) : NaN;
    const qtdOk = Number.isInteger(n) && n >= 0 && n <= 100_000;
    const motivoOk = motivo.trim().length > 0;
    setErroQtd(qtdOk ? null : "Digite um número inteiro, de 0 para cima.");
    setErroMotivo(motivoOk ? null : "Diga o motivo da correção.");
    if (!qtdOk || !motivoOk) return;
    setEnviando(true);
    const r = await aoSalvar(n, motivo.trim());
    setEnviando(false);
    if (r && !r.ok) setErroServidor(textoDoErro(r.erro));
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
      <p className="text-16 text-texto-apoio">
        Hoje a mesa {mesa.numero} tem {plural(mesa.quantidade, "placa")}. A diferença entra como correção.
      </p>
      <CampoTexto
        rotulo="Quantidade de hoje"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        value={quantidade}
        onChange={(e) => setQuantidade(e.target.value)}
        erro={erroQtd}
        altura={56}
        texto={20}
        disabled={desabilitado}
      />
      <CampoTexto
        rotulo="Motivo"
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        erro={erroMotivo}
        maxLength={500}
        altura={56}
        texto={18}
        placeholder="Ex.: placas contadas a mais"
        disabled={desabilitado}
      />
      {erroServidor && (
        <p role="alert" className="text-15 font-semibold text-perda-claro">
          {erroServidor}
        </p>
      )}
      <div className="flex gap-2.5 [&>*]:flex-1 tablet:justify-end tablet:[&>*]:flex-none">
        <Botao variante="contorno" altura={52} onClick={aoCancelar}>
          Cancelar
        </Botao>
        <Botao type="submit" altura={52} disabled={desabilitado} carregando={enviando}>
          Salvar
        </Botao>
      </div>
    </form>
  );
}

/** Primeira pintura enquanto o acesso e o estado são lidos (o mesmo cabeçalho, sem ações). */
export function EsqueletoMesas() {
  return (
    <div className="casca-rola bg-fundo text-texto" style={estiloDoSetor("mon")}>
      <CabecalhoTela
        hrefVoltar={HREF_MONTAGEM}
        rotuloVoltar="Voltar para a Montagem"
        sobretitulo={{ setor: "mon", texto: "Painel de mesas" }}
        titulo="Total hoje: —"
        classeTitulo={TITULO_CLASSE}
        tamanhoLogo={52}
        className="px-4 posto:px-7"
      />
      <main aria-busy="true" className="casca-rola-miolo p-3 tablet:px-6 tablet:py-4 posto:px-7">
        <div className="min-h-[320px] rounded-18 border border-borda bg-cartao" />
      </main>
    </div>
  );
}
