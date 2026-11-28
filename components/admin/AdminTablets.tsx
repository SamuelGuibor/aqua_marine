"use client";

import { useSearchParams } from "next/navigation";
import { type FormEvent, type RefObject, useEffect, useRef, useState, useTransition } from "react";

import { Botao, CampoTexto, EstadoVazio, PilulaEstado, RotuloSetor, Selecao } from "@/components/base";
import { TabelaCartoes } from "@/components/dados/TabelaCartoes";
import { type SetorId, validarNome } from "@/lib/dominio/tablets";

import { CaixaPainel, SecaoAdmin, ZonaDeRisco } from "./CascaAdmin";
import { ConfirmacaoEmbutida } from "./ConfirmacaoEmbutida";
import { copiarTexto, rolarAtePainel, trocarParametros } from "./navegacao-url";

// Admin › Tablets (SCRUM-41): lista e painel. Estado na URL (?tablet=<id>, ?novo=1, ?editar=1),
// trocado sem ir ao servidor; o QR de cada tablet já vem pronto do servidor. As ações são Server
// Actions recebidas por props (a galeria não passa nenhuma e só troca o que aparece).

export type TabletAdmin = {
  id: string;
  nome: string;
  setorId: SetorId | null;
  codigo: string;
  vinculado: boolean;
};

type Erro<E extends string> = { ok: false; erro: E };

export type AcoesAdminTablets = {
  criar: (dados: { nome: string; setorId: SetorId }) => Promise<
    { ok: true; tabletId: string; codigo: string } | Erro<"nome_vazio" | "nome_repetido" | "setor_invalido">
  >;
  editar: (dados: { tabletId: string; nome: string; setorId: SetorId }) => Promise<
    { ok: true } | Erro<"nome_vazio" | "nome_repetido" | "setor_invalido" | "nao_encontrado">
  >;
  gerarNovoCodigo: (tabletId: string) => Promise<{ ok: true; codigo: string } | Erro<"nao_encontrado">>;
  desvincular: (tabletId: string) => Promise<{ ok: true } | Erro<"nao_encontrado" | "sem_vinculo">>;
};

export type ModoTablet = "detalhe" | "novo" | "editar";
type ErroTablet = "nome_vazio" | "nome_repetido" | "setor_invalido" | "nao_encontrado" | "sem_vinculo" | "falha";
type Confirmacao = "novo-id" | "desvincular";

/** Como a tela abre quando a URL não diz nada (estados da galeria). */
export type InicialAdminTablets = {
  tablet?: string;
  modo?: ModoTablet;
  confirmacao?: Confirmacao;
  copiado?: boolean;
  /** Erro do formulário, com o nome já digitado. */
  erro?: ErroTablet;
  nome?: string;
};

export type AdminTabletsProps = {
  tablets: readonly TabletAdmin[];
  /** SVG do QR de cada tablet (`id` → marcação), gerado no servidor. */
  qrs: Readonly<Record<string, string>>;
  acoes?: AcoesAdminTablets;
  inicial?: InicialAdminTablets;
};

const MENSAGEM: Record<ErroTablet, string> = {
  nome_vazio: "Digite o nome do tablet.",
  nome_repetido: "Já existe um tablet com este nome. Use outro nome.",
  setor_invalido: "Escolha o setor do tablet.",
  nao_encontrado: "Este tablet não existe mais. Atualize a página.",
  sem_vinculo: "Este tablet já está aguardando vínculo.",
  falha: "Não foi possível salvar. Confira a conexão e tente de novo.",
};

const SETORES = [
  { valor: "inj", texto: "Injetora" },
  { valor: "mon", texto: "Montagem" },
  { valor: "tes", texto: "Teste & Embalagem" },
] as const;

const ehSetor = (valor: string): valor is SetorId => valor === "inj" || valor === "mon" || valor === "tes";

type Local = { chave: string; confirmacao: Confirmacao | null; copiado: boolean; erro: ErroTablet | null };

export function AdminTablets({ tablets, qrs, acoes, inicial }: AdminTabletsProps) {
  const params = useSearchParams();
  const daUrl = params.has("tablet") || params.has("novo") || params.has("editar");
  const pedido = daUrl ? params.get("tablet") : (inicial?.tablet ?? null);
  const modoPedido: ModoTablet = daUrl
    ? params.has("novo")
      ? "novo"
      : params.has("editar")
        ? "editar"
        : "detalhe"
    : (inicial?.modo ?? "detalhe");

  const selecionado = tablets.find((t) => t.id === pedido) ?? tablets[0] ?? null;
  // Lista vazia: o painel já abre no formulário.
  const modo: ModoTablet = selecionado ? modoPedido : "novo";
  const chave = `${modo}:${selecionado?.id ?? ""}`;

  // Confirmação, "Copiado" e erro valem só para o tablet e o modo em que apareceram.
  const [local, setLocal] = useState<Local>(() => ({
    chave,
    confirmacao: inicial?.confirmacao ?? null,
    copiado: inicial?.copiado ?? false,
    erro: null,
  }));
  const atual: Local = local.chave === chave ? local : { chave, confirmacao: null, copiado: false, erro: null };
  const mudar = (parte: Partial<Local>) => setLocal({ ...atual, ...parte });

  const [aviso, setAviso] = useState("");
  const [pendente, iniciar] = useTransition();
  const refNome = useRef<HTMLInputElement>(null);
  const relogioCopiado = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(relogioCopiado.current), []);

  function selecionar(id: string) {
    trocarParametros({ tablet: id, novo: null, editar: null });
    rolarAtePainel();
  }

  function abrirNovo() {
    trocarParametros({ novo: "1", editar: null });
    rolarAtePainel();
    refNome.current?.focus({ preventScroll: true });
  }

  async function copiar(codigo: string) {
    await copiarTexto(codigo);
    clearTimeout(relogioCopiado.current);
    setLocal({ ...atual, copiado: true });
    setAviso(`ID ${codigo} copiado.`);
    relogioCopiado.current = setTimeout(() => setLocal((l) => ({ ...l, copiado: false })), 2000);
  }

  function confirmar(tipo: Confirmacao, tablet: TabletAdmin) {
    if (!acoes) {
      mudar({ confirmacao: null });
      return;
    }
    iniciar(async () => {
      try {
        const r = tipo === "novo-id" ? await acoes.gerarNovoCodigo(tablet.id) : await acoes.desvincular(tablet.id);
        if (!r.ok) {
          setLocal((l) => ({ ...l, erro: r.erro }));
          return;
        }
        setLocal((l) => ({ ...l, confirmacao: null, erro: null }));
        setAviso(
          "codigo" in r
            ? `Novo ID gerado: ${r.codigo}. O tablet precisa ser vinculado de novo.`
            : `${tablet.nome} desvinculado.`,
        );
      } catch {
        setLocal((l) => ({ ...l, erro: "falha" }));
      }
    });
  }

  const lista =
    tablets.length === 0 ? (
      <EstadoVazio
        texto="Nenhum tablet cadastrado"
        detalhe="Crie o primeiro tablet e use o ID dele em Configurar tablet."
        acao={
          <Botao altura={52} texto={17} className="px-[22px]" onClick={abrirNovo}>
            + Novo tablet
          </Botao>
        }
      />
    ) : (
      <TabelaCartoes
        rotulo="Tablets"
        linhas={tablets}
        chaveDaLinha={(t) => t.id}
        corte="tablet"
        linhaSelecionada={modo === "novo" ? null : (selecionado?.id ?? null)}
        aoTocarLinha={(t) => selecionar(t.id)}
        colunas={[
          {
            chave: "nome",
            titulo: "Tablet",
            largura: "minmax(0,1.3fr)",
            rotuloNoCartao: false,
            celula: (t) => <b className="break-words font-bold">{t.nome}</b>,
          },
          {
            chave: "setor",
            titulo: "Setor",
            rotuloNoCartao: false,
            celula: (t) =>
              t.setorId ? (
                <RotuloSetor setor={t.setorId} tamanho={17} />
              ) : (
                <span className="text-texto-apoio">Sem setor</span>
              ),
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

  let conteudo;
  if (modo === "novo" || modo === "editar" || !selecionado) {
    const editando = modo === "editar" ? selecionado : null;
    conteudo = (
      <FormularioTablet
        key={chave}
        editando={editando}
        outros={tablets.filter((t) => t.id !== editando?.id)}
        refNome={refNome}
        focar={daUrl}
        nomeInicial={!daUrl ? inicial?.nome : undefined}
        erroInicial={!daUrl ? inicial?.erro : undefined}
        podeCancelar={tablets.length > 0}
        acoes={acoes}
        aoSalvar={(id) => {
          trocarParametros({ tablet: id ?? selecionado?.id ?? null, novo: null, editar: null });
          setAviso(editando ? "Tablet salvo." : "Tablet criado. O ID e o QR estão no painel.");
          rolarAtePainel();
        }}
        aoCancelar={() => {
          trocarParametros({ novo: null, editar: null });
          rolarAtePainel();
        }}
      />
    );
  } else {
    const t = selecionado;
    conteudo = (
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="break-words text-24 font-bold leading-tight">{t.nome}</h2>
            {t.setorId ? (
              <RotuloSetor setor={t.setorId} tamanho={16} className="text-texto-3" />
            ) : (
              <span className="text-16 text-texto-3">Sem setor</span>
            )}
          </div>
          <PilulaEstado estado={t.vinculado ? "vinculado" : "aguardando"} className="shrink-0" />
        </div>

        <div className="flex flex-col items-start gap-5 rounded-14 bg-fundo p-[18px] tablet:flex-row tablet:flex-wrap tablet:items-center">
          <div
            role="img"
            aria-label={`QR code do ID ${t.codigo}`}
            className="h-[132px] w-[132px] shrink-0 overflow-hidden rounded-8 bg-texto-branco [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: qrs[t.id] ?? "" }}
          />
          <div className="flex min-w-0 flex-col gap-1.5 tablet:[flex:1_1_180px]">
            <span className="text-15 text-texto-apoio">ID do tablet</span>
            <span className="break-words font-cond text-30 font-extrabold leading-none tracking-[.04em] tablet:text-36">
              {t.codigo}
            </span>
            <span className="text-15 leading-[1.45] text-texto-3">
              No tablet: Configurar tablet › colar o ID ou escanear o QR code.
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 tablet:grid-cols-2">
          <Botao
            altura={52}
            texto={17}
            icone={atual.copiado ? "check" : undefined}
            onClick={() => copiar(t.codigo)}
          >
            {atual.copiado ? "Copiado" : "Copiar ID"}
          </Botao>
          <Botao
            variante="contorno"
            altura={52}
            texto={17}
            onClick={() => {
              trocarParametros({ tablet: t.id, editar: "1", novo: null });
              rolarAtePainel();
            }}
          >
            Editar nome ou setor
          </Botao>
        </div>

        <ZonaDeRisco titulo="Se o tablet for trocado ou perdido">
          {atual.confirmacao === "novo-id" ? (
            <ConfirmacaoEmbutida
              tom="atencao"
              titulo="Gerar um novo ID?"
              texto={`O ID ${t.codigo} para de funcionar. O tablet que usa este ID para de registrar até ser vinculado de novo.`}
              rotuloConfirmar="Gerar novo ID"
              carregando={pendente}
              erro={atual.erro ? MENSAGEM[atual.erro] : null}
              aoConfirmar={() => confirmar("novo-id", t)}
              aoCancelar={() => mudar({ confirmacao: null, erro: null })}
            />
          ) : (
            <Botao
              variante="atencao"
              altura={52}
              texto={16}
              larguraTotal
              onClick={() => mudar({ confirmacao: "novo-id", erro: null })}
            >
              Gerar novo ID (o atual para de funcionar)
            </Botao>
          )}
          {atual.confirmacao === "desvincular" ? (
            <ConfirmacaoEmbutida
              tom="perigo"
              titulo="Desvincular este tablet?"
              texto="O tablet que usa este ID para de registrar até ser vinculado de novo. O ID continua o mesmo."
              rotuloConfirmar="Desvincular"
              carregando={pendente}
              erro={atual.erro ? MENSAGEM[atual.erro] : null}
              aoConfirmar={() => confirmar("desvincular", t)}
              aoCancelar={() => mudar({ confirmacao: null, erro: null })}
            />
          ) : (
            <Botao
              variante="perigo"
              altura={52}
              texto={16}
              larguraTotal
              disabled={!t.vinculado}
              title={t.vinculado ? undefined : "Só um tablet vinculado pode ser desvinculado."}
              onClick={() => mudar({ confirmacao: "desvincular", erro: null })}
            >
              Desvincular este tablet
            </Botao>
          )}
        </ZonaDeRisco>
      </div>
    );
  }

  return (
    <SecaoAdmin
      lista={lista}
      painel={
        <CaixaPainel rotulo={modo === "detalhe" && selecionado ? `Detalhe de ${selecionado.nome}` : "Cadastro de tablet"}>
          {conteudo}
          <p className="sr-only" aria-live="polite">
            {aviso}
          </p>
        </CaixaPainel>
      }
    />
  );
}

function FormularioTablet({
  editando,
  outros,
  refNome,
  focar,
  nomeInicial,
  erroInicial,
  podeCancelar,
  acoes,
  aoSalvar,
  aoCancelar,
}: {
  editando: TabletAdmin | null;
  outros: readonly TabletAdmin[];
  refNome: RefObject<HTMLInputElement | null>;
  focar: boolean;
  nomeInicial?: string;
  erroInicial?: ErroTablet;
  podeCancelar: boolean;
  acoes?: AcoesAdminTablets;
  aoSalvar: (tabletId: string | null) => void;
  aoCancelar: () => void;
}) {
  const [nome, setNome] = useState(editando?.nome ?? nomeInicial ?? "");
  const [setor, setSetor] = useState<string>(editando ? (editando.setorId ?? "") : "inj");
  const [erro, setErro] = useState<ErroTablet | null>(erroInicial ?? null);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    if (focar) refNome.current?.focus({ preventScroll: true });
  }, [focar, refNome]);

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const validado = validarNome(nome);
    if (!validado.ok) return setErro("nome_vazio");
    const minusculo = validado.nome.toLocaleLowerCase("pt-BR");
    if (outros.some((t) => t.nome.trim().toLocaleLowerCase("pt-BR") === minusculo)) return setErro("nome_repetido");
    if (!ehSetor(setor)) return setErro("setor_invalido");
    setErro(null);
    if (!acoes) return aoSalvar(null);

    iniciar(async () => {
      try {
        if (editando) {
          const r = await acoes.editar({ tabletId: editando.id, nome: validado.nome, setorId: setor });
          if (!r.ok) return setErro(r.erro);
          aoSalvar(editando.id);
        } else {
          const r = await acoes.criar({ nome: validado.nome, setorId: setor });
          if (!r.ok) return setErro(r.erro);
          aoSalvar(r.tabletId);
        }
      } catch {
        setErro("falha");
      }
    });
  }

  const erroDoNome = erro === "nome_vazio" || erro === "nome_repetido" ? MENSAGEM[erro] : undefined;
  const erroGeral = erro === "nao_encontrado" || erro === "falha" ? MENSAGEM[erro] : null;

  return (
    <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
      <h2 className="text-22 font-bold">{editando ? "Editar tablet" : "Novo tablet"}</h2>
      <CampoTexto
        ref={refNome}
        rotulo="Nome"
        name="nome"
        placeholder="Ex.: Tablet Injetora 2"
        autoComplete="off"
        maxLength={60}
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
        rotulo="Setor"
        name="setor"
        altura={56}
        texto={18}
        opcoes={SETORES}
        vazio={setor === "" ? "Escolha o setor" : undefined}
        value={setor}
        onChange={(e) => {
          setSetor(e.target.value);
          if (erro === "setor_invalido") setErro(null);
        }}
        erro={erro === "setor_invalido" ? MENSAGEM.setor_invalido : undefined}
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
            setErro(null);
          }}
        >
          Cancelar
        </Botao>
        <Botao type="submit" altura={52} texto={17} carregando={pendente}>
          {editando ? "Salvar" : "Criar e gerar ID"}
        </Botao>
      </div>
    </form>
  );
}
