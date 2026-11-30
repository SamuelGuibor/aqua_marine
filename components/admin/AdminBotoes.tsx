"use client";

import { useSearchParams } from "next/navigation";
import { type FormEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";

import { Botao, CampoTexto, EstadoVazio, PilulaEstado, Selecao } from "@/components/base";
import { TabelaCartoes } from "@/components/dados/TabelaCartoes";
import { NOME_DO_BOTAO_MAXIMO, validarNomeDoBotao, validarPorta } from "@/lib/dominio/botoes";

import type { BotaoAdmin, PainelDeBotoes } from "./botoes-tela";
import { CaixaPainel, SecaoAdmin, ZonaDeRisco } from "./CascaAdmin";
import { ConfirmacaoEmbutida } from "./ConfirmacaoEmbutida";
import { copiarTexto, rolarAtePainel, trocarParametros } from "./navegacao-url";

// Admin › Botões ESP32 (SCRUM-89): lista e painel, no arranjo de Admin › Tablets (o protótipo só tem a aba).
// Estado na URL (?botao=<id>, ?novo=1, ?editar=1), trocado sem ir ao servidor. O token fica só na memória da
// tela, logo depois de criar ou de gerar um novo: some ao trocar de botão, de modo ou de tela.

type Erro<E extends string> = { ok: false; erro: E };

type DadosDoFormulario = { nome: string; mesaId: string | null; porta: string | null };
type ErroDosDados = "nome_vazio" | "mesa_ocupada" | "mesa_invalida" | "porta_invalida";

export type AcoesAdminBotoes = {
  criar: (
    dados: DadosDoFormulario,
  ) => Promise<{ ok: true; botaoId: string; token: string } | Erro<ErroDosDados | "sem_segredo">>;
  editar: (dados: DadosDoFormulario & { botaoId: string }) => Promise<{ ok: true } | Erro<ErroDosDados | "nao_encontrado">>;
  gerarNovoToken: (botaoId: string) => Promise<{ ok: true; token: string } | Erro<"nao_encontrado" | "sem_segredo">>;
  desativar: (botaoId: string) => Promise<{ ok: true } | Erro<"nao_encontrado">>;
  reativar: (botaoId: string) => Promise<{ ok: true } | Erro<"nao_encontrado">>;
};

export type ModoBotao = "detalhe" | "novo" | "editar";
type ErroBotao = ErroDosDados | "nao_encontrado" | "sem_segredo" | "falha";
type Confirmacao = "novo-token" | "desativar";

/** Como a tela abre quando a URL não diz nada (estados da galeria). */
export type InicialAdminBotoes = {
  botao?: string;
  modo?: ModoBotao;
  confirmacao?: Confirmacao;
  copiado?: boolean;
  /** Token de exemplo, à mostra no botão selecionado (só sem ações: a galeria). */
  token?: string;
  /** Erro do formulário, com o nome já digitado. */
  erro?: ErroBotao;
  nome?: string;
};

export type AdminBotoesProps = {
  painel: PainelDeBotoes;
  acoes?: AcoesAdminBotoes;
  inicial?: InicialAdminBotoes;
  /** A última atualização automática falhou. */
  semAtualizar?: boolean;
  /** Depois de uma ação: ler a lista de novo. */
  aoMudar?: () => void;
};

const MENSAGEM: Record<ErroBotao, string> = {
  nome_vazio: `Digite o nome do botão (até ${NOME_DO_BOTAO_MAXIMO} caracteres).`,
  mesa_ocupada: "Esta mesa já tem um botão. Escolha outra mesa.",
  mesa_invalida: "Esta mesa não está disponível. Escolha outra.",
  porta_invalida: "A porta é um número de 1 a 999.",
  nao_encontrado: "Este botão não existe mais. Atualize a página.",
  sem_segredo: "O servidor está sem o ESP32_PULSO_SEGREDO e não consegue gerar o token. Configure a variável e tente de novo.",
  falha: "Não foi possível salvar. Confira a conexão e tente de novo.",
};

const textoDaMesa = (numero: number | null) => (numero === null ? "Sem mesa" : `Mesa ${numero}`);

type Local = { chave: string; confirmacao: Confirmacao | null; copiado: boolean; erro: ErroBotao | null };

/** O token recém-gerado. `visto` depois que o detalhe dele apareceu: sair dali o descarta. */
type TokenNaTela = { botaoId: string; valor: string; visto: boolean };

export function AdminBotoes({ painel, acoes, inicial, semAtualizar, aoMudar }: AdminBotoesProps) {
  const { botoes, mesas } = painel;
  const params = useSearchParams();
  const daUrl = params.has("botao") || params.has("novo") || params.has("editar");
  const pedido = daUrl ? params.get("botao") : (inicial?.botao ?? null);
  const modoPedido: ModoBotao = daUrl
    ? params.has("novo")
      ? "novo"
      : params.has("editar")
        ? "editar"
        : "detalhe"
    : (inicial?.modo ?? "detalhe");

  const selecionado = botoes.find((b) => b.id === pedido) ?? botoes[0] ?? null;
  // Lista vazia: o painel já abre no formulário.
  const modo: ModoBotao = selecionado ? modoPedido : "novo";
  const chave = `${modo}:${selecionado?.id ?? ""}`;

  // Confirmação, "Copiado" e erro valem só para o botão e o modo em que apareceram.
  const [local, setLocal] = useState<Local>(() => ({
    chave,
    confirmacao: inicial?.confirmacao ?? null,
    copiado: inicial?.copiado ?? false,
    erro: null,
  }));
  const atual: Local = local.chave === chave ? local : { chave, confirmacao: null, copiado: false, erro: null };
  const mudar = (parte: Partial<Local>) => setLocal({ ...atual, ...parte });

  const [token, setToken] = useState<TokenNaTela | null>(null);
  const noDetalheDoToken = token !== null && modo === "detalhe" && selecionado?.id === token.botaoId;
  if (token && noDetalheDoToken && !token.visto) setToken({ ...token, visto: true });
  else if (token && !noDetalheDoToken && token.visto) setToken(null);
  // O Next guarda a tela escondida (<Activity>) ao navegar: sem isto o token voltaria junto com ela.
  useLayoutEffect(() => () => setToken(null), []);
  const tokenAMostra = noDetalheDoToken ? token.valor : !acoes && modo === "detalhe" ? (inicial?.token ?? null) : null;

  const [aviso, setAviso] = useState("");
  const [pendente, iniciar] = useTransition();
  const refNome = useRef<HTMLInputElement>(null);
  const relogioCopiado = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(relogioCopiado.current), []);

  function selecionar(id: string) {
    if (id !== token?.botaoId) setToken(null);
    trocarParametros({ botao: id, novo: null, editar: null });
    rolarAtePainel();
  }

  function abrirNovo() {
    setToken(null);
    trocarParametros({ novo: "1", editar: null });
    rolarAtePainel();
    refNome.current?.focus({ preventScroll: true });
  }

  async function copiar(valor: string) {
    const ok = await copiarTexto(valor);
    clearTimeout(relogioCopiado.current);
    setLocal({ ...atual, copiado: ok });
    setAviso(ok ? "Token copiado." : "Não foi possível copiar. Selecione o token e copie à mão.");
    relogioCopiado.current = setTimeout(() => setLocal((l) => ({ ...l, copiado: false })), 2000);
  }

  function executar(botao: BotaoAdmin, acao: Confirmacao | "reativar") {
    if (!acoes) {
      mudar({ confirmacao: null });
      return;
    }
    // Com a chave de agora: o "Reativar" não passa pela confirmação, e o erro não pode se perder.
    const falhou = (erro: ErroBotao) => setLocal({ ...atual, erro });
    iniciar(async () => {
      try {
        const r =
          acao === "novo-token"
            ? await acoes.gerarNovoToken(botao.id)
            : acao === "desativar"
              ? await acoes.desativar(botao.id)
              : await acoes.reativar(botao.id);
        if (!r.ok) {
          falhou(r.erro);
          return;
        }
        setLocal((l) => ({ ...l, confirmacao: null, erro: null, copiado: false }));
        if ("token" in r && typeof r.token === "string") {
          setToken({ botaoId: botao.id, valor: r.token, visto: false });
          // Sem ?botao= a seleção é a primeira da lista: fixa na URL o botão do token.
          trocarParametros({ botao: botao.id, novo: null, editar: null });
          setAviso("Novo token gerado. Ele aparece no painel só desta vez.");
        } else {
          setAviso(acao === "desativar" ? `${botao.nome} desativado.` : `${botao.nome} reativado.`);
        }
        aoMudar?.();
      } catch {
        falhou("falha");
      }
    });
  }

  const lista =
    botoes.length === 0 ? (
      <EstadoVazio
        texto="Nenhum botão cadastrado"
        detalhe="Crie o primeiro botão e grave o token dele no ESP32."
        acao={
          <Botao altura={52} texto={17} className="px-[22px]" onClick={abrirNovo}>
            + Novo botão
          </Botao>
        }
      />
    ) : (
      <TabelaCartoes
        rotulo="Botões ESP32"
        linhas={botoes}
        chaveDaLinha={(b) => b.id}
        corte="tablet"
        linhaSelecionada={modo === "novo" ? null : (selecionado?.id ?? null)}
        aoTocarLinha={(b) => selecionar(b.id)}
        colunas={[
          {
            chave: "nome",
            titulo: "Botão",
            largura: "minmax(0,1.3fr)",
            rotuloNoCartao: false,
            celula: (b) => <b className="font-bold [overflow-wrap:anywhere]">{b.nome}</b>,
          },
          {
            chave: "mesa",
            titulo: "Mesa",
            largura: "minmax(0,0.8fr)",
            rotuloNoCartao: false,
            celula: (b) => (
              <span className={b.mesaNumero === null ? "text-texto-apoio" : undefined}>{textoDaMesa(b.mesaNumero)}</span>
            ),
          },
          {
            chave: "situacao",
            titulo: "Situação",
            largura: "170px",
            rotuloNoCartao: false,
            alinharCartao: "fim",
            celula: (b) => <PilulaEstado estado={b.situacao} />,
          },
          {
            chave: "pulso",
            titulo: "Último pulso",
            largura: "140px",
            rotuloNoCartao: false,
            alinharCartao: "fim",
            celula: (b) => (
              <span className="text-15 tabular-nums text-texto-2">
                {b.ultimoPulso ?? <span className="text-texto-apoio">Sem pulso</span>}
              </span>
            ),
          },
        ]}
        cartao={{ colunas: "minmax(0,1fr) auto", areas: ["nome situacao", "mesa pulso"] }}
      />
    );

  let conteudo;
  if (modo === "novo" || modo === "editar" || !selecionado) {
    const editando = modo === "editar" ? selecionado : null;
    conteudo = (
      <FormularioBotao
        key={chave}
        editando={editando}
        mesas={mesas}
        refNome={refNome}
        focar={daUrl}
        nomeInicial={!daUrl ? inicial?.nome : undefined}
        erroInicial={!daUrl ? inicial?.erro : undefined}
        podeCancelar={botoes.length > 0}
        acoes={acoes}
        aoSalvar={(criado) => {
          if (criado) setToken({ botaoId: criado.botaoId, valor: criado.token, visto: false });
          trocarParametros({ botao: criado?.botaoId ?? selecionado?.id ?? null, novo: null, editar: null });
          setAviso(editando ? "Botão salvo." : "Botão criado. O token aparece no painel só desta vez.");
          aoMudar?.();
          rolarAtePainel();
        }}
        aoCancelar={() => {
          trocarParametros({ novo: null, editar: null });
          rolarAtePainel();
        }}
      />
    );
  } else {
    const b = selecionado;
    const desativado = b.situacao === "desativado";
    const fatos = [
      { rotulo: "Porta", valor: b.porta === null ? "Sem porta" : String(b.porta) },
      { rotulo: "Último sinal", valor: b.ultimoSinal ?? "Nunca" },
      { rotulo: "Último pulso", valor: b.ultimoPulso ?? "Sem pulso" },
      { rotulo: "Versão do firmware", valor: b.firmware ?? "—" },
      { rotulo: "Sinal do Wi-Fi", valor: b.wifi ?? "—" },
    ];
    conteudo = (
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-24 font-bold leading-tight [overflow-wrap:anywhere]">{b.nome}</h2>
            <span className="text-16 text-texto-3">{textoDaMesa(b.mesaNumero)}</span>
          </div>
          <PilulaEstado estado={b.situacao} className="shrink-0" />
        </div>

        {tokenAMostra && (
          <div className="flex min-w-0 flex-col gap-2 rounded-14 border border-atencao-borda bg-fundo p-[18px]">
            <span className="text-15 text-texto-apoio">Token do botão</span>
            <code className="select-all break-all font-mono text-16 font-bold leading-snug tablet:text-20">
              {tokenAMostra}
            </code>
            <p className="text-15 font-semibold leading-[1.45] text-atencao-claro">
              Copie agora: o token não será mostrado de novo.
            </p>
            <p className="text-15 leading-[1.45] text-texto-3">
              Cole em TOKEN_DO_BOTAO, no arquivo include/config.h do firmware, e grave o ESP32.
            </p>
          </div>
        )}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-14 bg-fundo p-[18px] tablet:grid-cols-3 largo:grid-cols-2">
          {fatos.map((f) => (
            <div key={f.rotulo} className="flex min-w-0 flex-col">
              <dt className="text-15 text-texto-apoio">{f.rotulo}</dt>
              <dd className="break-words text-17 font-semibold">{f.valor}</dd>
            </div>
          ))}
        </dl>

        <div className="grid grid-cols-1 gap-2.5 tablet:grid-cols-2">
          {tokenAMostra && (
            <Botao
              altura={52}
              texto={17}
              icone={atual.copiado ? "check" : undefined}
              onClick={() => copiar(tokenAMostra)}
            >
              {atual.copiado ? "Copiado" : "Copiar token"}
            </Botao>
          )}
          <Botao
            variante="contorno"
            altura={52}
            texto={17}
            className={tokenAMostra ? undefined : "tablet:col-span-2"}
            onClick={() => {
              setToken(null);
              trocarParametros({ botao: b.id, editar: "1", novo: null });
              rolarAtePainel();
            }}
          >
            Editar nome ou mesa
          </Botao>
        </div>

        <ZonaDeRisco titulo="Se o botão for trocado ou perdido">
          {atual.confirmacao === "novo-token" ? (
            <ConfirmacaoEmbutida
              tom="atencao"
              titulo="Gerar um novo token?"
              texto="O token atual para de funcionar na hora. O botão só volta a contar depois de receber o token novo."
              rotuloConfirmar="Gerar novo token"
              carregando={pendente}
              erro={atual.erro ? MENSAGEM[atual.erro] : null}
              aoConfirmar={() => executar(b, "novo-token")}
              aoCancelar={() => mudar({ confirmacao: null, erro: null })}
            />
          ) : (
            <Botao
              variante="atencao"
              altura={52}
              texto={16}
              larguraTotal
              onClick={() => mudar({ confirmacao: "novo-token", erro: null })}
            >
              Gerar novo token (o atual para de funcionar)
            </Botao>
          )}
          {desativado ? (
            <>
              <Botao variante="contorno" altura={52} texto={16} larguraTotal carregando={pendente} onClick={() => executar(b, "reativar")}>
                Reativar
              </Botao>
              {atual.erro && atual.confirmacao === null && (
                <p role="alert" className="text-15 font-semibold text-perda-claro">
                  {MENSAGEM[atual.erro]}
                </p>
              )}
            </>
          ) : atual.confirmacao === "desativar" ? (
            <ConfirmacaoEmbutida
              tom="perigo"
              titulo="Desativar este botão?"
              texto="Os apertos dele deixam de contar até ele ser reativado. O que já foi contado continua."
              rotuloConfirmar="Desativar"
              carregando={pendente}
              erro={atual.erro ? MENSAGEM[atual.erro] : null}
              aoConfirmar={() => executar(b, "desativar")}
              aoCancelar={() => mudar({ confirmacao: null, erro: null })}
            />
          ) : (
            <Botao
              variante="perigo"
              altura={52}
              texto={16}
              larguraTotal
              onClick={() => mudar({ confirmacao: "desativar", erro: null })}
            >
              Desativar este botão
            </Botao>
          )}
        </ZonaDeRisco>
      </div>
    );
  }

  return (
    <SecaoAdmin
      lista={
        <>
          {semAtualizar && (
            <p role="status" className="text-15 font-semibold text-atencao-claro">
              Não foi possível atualizar a lista. Tentando de novo…
            </p>
          )}
          {lista}
        </>
      }
      painel={
        <CaixaPainel rotulo={modo === "detalhe" && selecionado ? `Detalhe de ${selecionado.nome}` : "Cadastro de botão"}>
          {conteudo}
          <p className="sr-only" aria-live="polite">
            {aviso}
          </p>
        </CaixaPainel>
      }
    />
  );
}

function FormularioBotao({
  editando,
  mesas,
  refNome,
  focar,
  nomeInicial,
  erroInicial,
  podeCancelar,
  acoes,
  aoSalvar,
  aoCancelar,
}: {
  editando: BotaoAdmin | null;
  mesas: PainelDeBotoes["mesas"];
  refNome: RefObject<HTMLInputElement | null>;
  focar: boolean;
  nomeInicial?: string;
  erroInicial?: ErroBotao;
  podeCancelar: boolean;
  acoes?: AcoesAdminBotoes;
  /** Na criação vem o botão novo e o token dele; na edição, `null`. */
  aoSalvar: (criado: { botaoId: string; token: string } | null) => void;
  aoCancelar: () => void;
}) {
  const [nome, setNome] = useState(editando?.nome ?? nomeInicial ?? "");
  const [mesaId, setMesaId] = useState(editando?.mesaId ?? "");
  const [porta, setPorta] = useState(editando?.porta == null ? "" : String(editando.porta));
  const [erro, setErro] = useState<ErroBotao | null>(erroInicial ?? null);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    if (focar) refNome.current?.focus({ preventScroll: true });
  }, [focar, refNome]);

  // Só as mesas sem botão (e a que este botão já tem).
  const livres = mesas.filter((m) => m.botaoId === null || m.botaoId === editando?.id);
  const opcoes = livres.map((m) => ({ valor: m.id, texto: `Mesa ${m.numero}` }));
  // Mesa desativada que o botão ainda tem não está na lista: aparece para não ser trocada sem querer.
  if (editando?.mesaId && !livres.some((m) => m.id === editando.mesaId)) {
    opcoes.push({ valor: editando.mesaId, texto: textoDaMesa(editando.mesaNumero) });
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const validado = validarNomeDoBotao(nome);
    if (!validado.ok) return setErro("nome_vazio");
    if (!validarPorta(porta).ok) return setErro("porta_invalida");
    setErro(null);
    if (!acoes) return aoSalvar(null);

    const dados = { nome: validado.nome, mesaId: mesaId || null, porta: porta.trim() || null };
    iniciar(async () => {
      try {
        if (editando) {
          const r = await acoes.editar({ botaoId: editando.id, ...dados });
          if (!r.ok) return setErro(r.erro);
          aoSalvar(null);
        } else {
          const r = await acoes.criar(dados);
          if (!r.ok) return setErro(r.erro);
          aoSalvar({ botaoId: r.botaoId, token: r.token });
        }
      } catch {
        setErro("falha");
      }
    });
  }

  const erroDoNome = erro === "nome_vazio" ? MENSAGEM[erro] : undefined;
  const erroDaMesa = erro === "mesa_ocupada" || erro === "mesa_invalida" ? MENSAGEM[erro] : undefined;
  const erroDaPorta = erro === "porta_invalida" ? MENSAGEM[erro] : undefined;
  const erroGeral = erro === "nao_encontrado" || erro === "sem_segredo" || erro === "falha" ? MENSAGEM[erro] : null;

  return (
    <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
      <h2 className="text-22 font-bold">{editando ? "Editar botão" : "Novo botão"}</h2>
      <CampoTexto
        ref={refNome}
        rotulo="Nome"
        name="nome"
        placeholder="Ex.: Botão da mesa 1"
        autoComplete="off"
        maxLength={NOME_DO_BOTAO_MAXIMO}
        altura={56}
        texto={18}
        value={nome}
        onChange={(e) => {
          setNome(e.target.value);
          if (erroDoNome) setErro(null);
        }}
        erro={erroDoNome}
      />
      <Selecao
        rotulo="Mesa"
        name="mesa"
        altura={56}
        texto={18}
        opcoes={opcoes}
        vazio="Sem mesa"
        value={mesaId}
        onChange={(e) => {
          setMesaId(e.target.value);
          if (erroDaMesa) setErro(null);
        }}
        erro={erroDaMesa}
      />
      <CampoTexto
        rotulo="Porta (opcional)"
        name="porta"
        inputMode="numeric"
        autoComplete="off"
        maxLength={3}
        altura={56}
        texto={18}
        dica="Só informativo: aparece na tela de Mesas."
        value={porta}
        onChange={(e) => {
          setPorta(e.target.value);
          if (erroDaPorta) setErro(null);
        }}
        erro={erroDaPorta}
      />
      {erroGeral && (
        <p role="alert" className="text-15 font-semibold text-perda-claro">
          {erroGeral}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <Botao
          variante="contorno"
          altura={52}
          texto={17}
          disabled={pendente}
          onClick={() => {
            if (podeCancelar) return aoCancelar();
            setNome("");
            setPorta("");
            setMesaId("");
            setErro(null);
          }}
        >
          Cancelar
        </Botao>
        <Botao type="submit" altura={52} texto={17} carregando={pendente}>
          {editando ? "Salvar" : "Criar e gerar token"}
        </Botao>
      </div>
    </form>
  );
}
