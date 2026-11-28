"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, type RefObject, useEffect, useRef, useState, useTransition } from "react";

import { Botao, CampoSenha, CampoTexto, PilulaEstado, Selecao } from "@/components/base";
import { TabelaCartoes } from "@/components/dados/TabelaCartoes";

import { CaixaPainel, SecaoAdmin, ZonaDeRisco } from "./CascaAdmin";
import { ConfirmacaoEmbutida } from "./ConfirmacaoEmbutida";
import { NOME_DO_PAPEL } from "./formatos";
import { rolarAtePainel, trocarParametros } from "./navegacao-url";

// Admin › Usuários (SCRUM-43): lista e painel, na linguagem de Admin › Tablets. Estado na URL
// (?usuario=<id>, ?novo=1), trocado sem ir ao servidor. A senha digitada só existe no campo:
// depois de salvar, o campo é limpo e a senha não aparece em lugar nenhum.

export type PapelUsuario = "rh" | "admin";

export type UsuarioAdmin = {
  id: string;
  nome: string;
  papel: PapelUsuario;
  /** Texto pronto ("Hoje, 09:49", "Nunca entrou"). */
  ultimoAcesso: string;
  ativo: boolean;
  /** É quem está usando a tela. */
  voce: boolean;
};

type Erro<E extends string> = { ok: false; erro: E };

export type AcoesAdminUsuarios = {
  criar: (dados: { nome: string; papel: PapelUsuario; senha: string }) => Promise<
    { ok: true; usuarioId: string } | Erro<"nome_vazio" | "senha_curta" | "senha_longa" | "senha_repetida" | "papel_invalido">
  >;
  redefinirSenha: (dados: { usuarioId: string; senha: string }) => Promise<
    { ok: true } | Erro<"senha_curta" | "senha_longa" | "senha_repetida" | "nao_encontrado">
  >;
  desativar: (usuarioId: string) => Promise<{ ok: true } | Erro<"a_si_mesmo" | "ultimo_admin" | "nao_encontrado">>;
};

type ErroUsuario =
  | "nome_vazio"
  | "senha_curta"
  | "senha_longa"
  | "senha_repetida"
  | "papel_invalido"
  | "nao_encontrado"
  | "a_si_mesmo"
  | "ultimo_admin"
  | "falha";

export type ModoUsuario = "detalhe" | "novo";
type Aberto = "senha" | "desativar";

/** Como a tela abre quando a URL não diz nada (estados da galeria). */
export type InicialAdminUsuarios = {
  usuario?: string;
  modo?: ModoUsuario;
  aberto?: Aberto;
  erro?: ErroUsuario;
  /** Valores já digitados no formulário (galeria). */
  nome?: string;
  senha?: string;
};

export type AdminUsuariosProps = {
  usuarios: readonly UsuarioAdmin[];
  acoes?: AcoesAdminUsuarios;
  inicial?: InicialAdminUsuarios;
};

const SENHA_MINIMA = 8;
// O mesmo teto de lib/auth/login.ts (SENHA_MAXIMA); repetido aqui para não levar o argon2 ao navegador.
const SENHA_MAXIMA = 256;

const MENSAGEM: Record<ErroUsuario, string> = {
  nome_vazio: "Digite o nome da pessoa.",
  senha_curta: `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`,
  senha_longa: `A senha pode ter no máximo ${SENHA_MAXIMA} caracteres.`,
  senha_repetida: "Esta senha já é usada por outra pessoa. Escolha outra.",
  papel_invalido: "Escolha o papel.",
  nao_encontrado: "Este usuário não existe mais. Atualize a página.",
  a_si_mesmo: "Você não pode desativar o seu próprio usuário.",
  ultimo_admin: "Este é o último administrador ativo. Cadastre outro administrador antes de desativar este.",
  falha: "Não foi possível salvar. Confira a conexão e tente de novo.",
};

const PAPEIS = [
  { valor: "rh", texto: "RH" },
  { valor: "admin", texto: "Administração" },
] as const;

const DICA_DA_SENHA = `Mínimo de ${SENHA_MINIMA} caracteres. Passe a senha para a pessoa; ela não aparece depois de salva.`;

const curta = (senha: string) => [...senha].length < SENHA_MINIMA;

function Situacao({ ativo }: { ativo: boolean }) {
  return ativo ? <PilulaEstado estado="ativa" texto="Ativo" /> : <PilulaEstado estado="fechado" texto="Desativado" />;
}

type Local = { chave: string; aberto: Aberto | null; erro: ErroUsuario | null; feito: string | null };

export function AdminUsuarios({ usuarios, acoes, inicial }: AdminUsuariosProps) {
  const router = useRouter();
  const params = useSearchParams();
  const daUrl = params.has("usuario") || params.has("novo");
  const pedido = daUrl ? params.get("usuario") : (inicial?.usuario ?? null);
  const modoPedido: ModoUsuario = daUrl ? (params.has("novo") ? "novo" : "detalhe") : (inicial?.modo ?? "detalhe");

  const selecionado = usuarios.find((u) => u.id === pedido) ?? usuarios[0] ?? null;
  const modo: ModoUsuario = selecionado ? modoPedido : "novo";
  const chave = `${modo}:${selecionado?.id ?? ""}`;

  const [local, setLocal] = useState<Local>(() => ({
    chave,
    aberto: inicial?.aberto ?? null,
    erro: inicial?.aberto === "desativar" ? (inicial.erro ?? null) : null,
    feito: null,
  }));
  const atual: Local = local.chave === chave ? local : { chave, aberto: null, erro: null, feito: null };
  const mudar = (parte: Partial<Local>) => setLocal({ ...atual, ...parte });

  const [pendente, iniciar] = useTransition();
  const refPrimeiro = useRef<HTMLInputElement>(null);

  function selecionar(id: string) {
    trocarParametros({ usuario: id, novo: null });
    rolarAtePainel();
  }

  function desativar(u: UsuarioAdmin) {
    if (!acoes) return mudar({ aberto: null });
    iniciar(async () => {
      try {
        const r = await acoes.desativar(u.id);
        if (!r.ok) return setLocal((l) => ({ ...l, erro: r.erro }));
        setLocal((l) => ({ ...l, aberto: null, erro: null, feito: `${u.nome} foi desativado e não entra mais no sistema.` }));
        router.refresh();
      } catch {
        setLocal((l) => ({ ...l, erro: "falha" }));
      }
    });
  }

  const lista = (
    <TabelaCartoes
      rotulo="Usuários"
      linhas={usuarios}
      chaveDaLinha={(u) => u.id}
      corte="tablet"
      linhaSelecionada={modo === "novo" ? null : (selecionado?.id ?? null)}
      aoTocarLinha={(u) => selecionar(u.id)}
      vazio="Nenhum usuário cadastrado."
      colunas={[
        {
          chave: "nome",
          titulo: "Nome",
          largura: "minmax(0,1.3fr)",
          rotuloNoCartao: false,
          celula: (u) => (
            <span className="break-words">
              <b className="font-bold">{u.nome}</b>
              {u.voce && <span className="text-15 text-texto-apoio"> (você)</span>}
            </span>
          ),
        },
        {
          chave: "papel",
          titulo: "Papel",
          rotuloNoCartao: false,
          celula: (u) => NOME_DO_PAPEL[u.papel],
        },
        {
          chave: "acesso",
          titulo: "Último acesso",
          largura: "170px",
          rotuloNoCartao: false,
          alinharCartao: "fim",
          celula: (u) => (
            <span className="text-15 text-texto-2">
              {/* No cartão do celular (sem cabeçalho de colunas) a data precisa dizer o que é. */}
              <span aria-hidden="true" className="text-texto-apoio tablet:hidden">
                Acesso:{" "}
              </span>
              {u.ultimoAcesso}
            </span>
          ),
        },
        {
          chave: "situacao",
          titulo: "Situação",
          largura: "140px",
          rotuloNoCartao: false,
          alinharCartao: "fim",
          celula: (u) => <Situacao ativo={u.ativo} />,
        },
      ]}
      cartao={{ colunas: "minmax(0,1fr) auto", areas: ["nome situacao", "papel acesso"] }}
    />
  );

  let conteudo;
  if (modo === "novo" || !selecionado) {
    conteudo = (
      <FormularioUsuario
        key={chave}
        refNome={refPrimeiro}
        focar={daUrl}
        inicial={!daUrl ? inicial : undefined}
        podeCancelar={usuarios.length > 0}
        acoes={acoes}
        aoCriar={(id) => {
          trocarParametros({ usuario: id, novo: null });
          router.refresh();
          rolarAtePainel();
        }}
        aoCancelar={() => {
          trocarParametros({ novo: null });
          rolarAtePainel();
        }}
      />
    );
  } else {
    const u = selecionado;
    conteudo = (
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="break-words text-24 font-bold leading-tight">
              {u.nome}
              {u.voce && <span className="text-17 font-semibold text-texto-apoio"> (você)</span>}
            </h2>
            <span className="text-16 text-texto-3">{NOME_DO_PAPEL[u.papel]}</span>
          </div>
          <Situacao ativo={u.ativo} />
        </div>

        <dl className="flex flex-col gap-1 rounded-14 bg-fundo p-[18px]">
          <dt className="text-15 text-texto-apoio">Último acesso</dt>
          <dd className="text-18 font-semibold">{u.ultimoAcesso}</dd>
        </dl>

        {atual.feito && (
          <p role="status" className="rounded-12 border border-boa-borda bg-boa-fundo px-4 py-3 text-16 font-semibold text-boa-claro">
            {atual.feito}
          </p>
        )}

        {!u.ativo ? (
          <p className="text-16 text-texto-apoio">
            Este usuário está desativado: não entra mais no sistema. O histórico continua com o nome dele.
          </p>
        ) : (
          <>
            {atual.aberto === "senha" ? (
              <FormularioSenha
                key={`senha:${u.id}`}
                usuario={u}
                senhaInicial={!daUrl ? inicial?.senha : undefined}
                erroInicial={!daUrl && inicial?.aberto === "senha" ? inicial.erro : undefined}
                acoes={acoes}
                aoCancelar={() => mudar({ aberto: null })}
                aoSalvar={() => {
                  mudar({ aberto: null, feito: "Senha trocada. A pessoa sai dos aparelhos e entra de novo com a senha nova." });
                  router.refresh();
                }}
              />
            ) : (
              <Botao variante="contorno" altura={52} texto={17} larguraTotal onClick={() => mudar({ aberto: "senha", feito: null })}>
                Redefinir senha
              </Botao>
            )}

            <ZonaDeRisco titulo="Se a pessoa não usa mais o sistema">
              {atual.aberto === "desativar" ? (
                <ConfirmacaoEmbutida
                  tom="perigo"
                  titulo={`Desativar ${u.nome}?`}
                  texto="A pessoa não entra mais no sistema e sai dos aparelhos onde estiver. O usuário fica na lista como Desativado; o histórico continua com o nome dele."
                  rotuloConfirmar="Desativar"
                  carregando={pendente}
                  erro={atual.erro ? MENSAGEM[atual.erro] : null}
                  aoConfirmar={() => desativar(u)}
                  aoCancelar={() => mudar({ aberto: null, erro: null })}
                />
              ) : (
                <Botao
                  variante="perigo"
                  altura={52}
                  texto={16}
                  larguraTotal
                  onClick={() => mudar({ aberto: "desativar", erro: null, feito: null })}
                >
                  Desativar usuário
                </Botao>
              )}
            </ZonaDeRisco>
          </>
        )}
      </div>
    );
  }

  return (
    <SecaoAdmin
      lista={lista}
      painel={
        <CaixaPainel rotulo={modo === "detalhe" && selecionado ? `Detalhe de ${selecionado.nome}` : "Cadastro de usuário"}>
          {conteudo}
        </CaixaPainel>
      }
    />
  );
}

function BotoesDoFormulario({
  pendente,
  rotulo,
  aoCancelar,
}: {
  pendente: boolean;
  rotulo: string;
  aoCancelar: () => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Botao variante="contorno" altura={52} texto={17} disabled={pendente} onClick={aoCancelar}>
        Cancelar
      </Botao>
      <Botao type="submit" altura={52} texto={17} carregando={pendente}>
        {rotulo}
      </Botao>
    </div>
  );
}

function FormularioUsuario({
  refNome,
  focar,
  inicial,
  podeCancelar,
  acoes,
  aoCriar,
  aoCancelar,
}: {
  refNome: RefObject<HTMLInputElement | null>;
  focar: boolean;
  inicial?: InicialAdminUsuarios;
  podeCancelar: boolean;
  acoes?: AcoesAdminUsuarios;
  aoCriar: (usuarioId: string) => void;
  aoCancelar: () => void;
}) {
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [papel, setPapel] = useState<PapelUsuario>("rh");
  const [senha, setSenha] = useState(inicial?.senha ?? "");
  const [erro, setErro] = useState<ErroUsuario | null>(inicial?.erro ?? null);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    if (focar) refNome.current?.focus({ preventScroll: true });
  }, [focar, refNome]);

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!nome.trim()) return setErro("nome_vazio");
    if (curta(senha)) return setErro("senha_curta");
    setErro(null);
    if (!acoes) return;
    iniciar(async () => {
      try {
        const r = await acoes.criar({ nome: nome.trim(), papel, senha });
        if (!r.ok) return setErro(r.erro);
        setSenha("");
        aoCriar(r.usuarioId);
      } catch {
        setErro("falha");
      }
    });
  }

  const erroDaSenha = erro === "senha_curta" || erro === "senha_longa" || erro === "senha_repetida" ? MENSAGEM[erro] : undefined;
  const erroGeral = erro === "falha" || erro === "nao_encontrado" ? MENSAGEM[erro] : null;

  return (
    <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
      <h2 className="text-22 font-bold">Novo usuário</h2>
      <CampoTexto
        ref={refNome}
        rotulo="Nome"
        name="nome"
        placeholder="Ex.: Maria (RH)"
        autoComplete="off"
        maxLength={80}
        altura={56}
        texto={18}
        value={nome}
        onChange={(e) => {
          setNome(e.target.value);
          if (erro === "nome_vazio") setErro(null);
        }}
        erro={erro === "nome_vazio" ? MENSAGEM.nome_vazio : undefined}
      />
      <Selecao
        rotulo="Papel"
        name="papel"
        altura={56}
        texto={18}
        opcoes={PAPEIS}
        value={papel}
        onChange={(e) => setPapel(e.target.value === "admin" ? "admin" : "rh")}
        dica="RH vê o RH. Administração vê também o Admin."
        erro={erro === "papel_invalido" ? MENSAGEM.papel_invalido : undefined}
      />
      <CampoSenha
        rotulo="Senha"
        name="senha"
        autoComplete="new-password"
        maxLength={SENHA_MAXIMA}
        altura={56}
        texto={18}
        value={senha}
        onChange={(e) => {
          setSenha(e.target.value);
          if (erroDaSenha) setErro(null);
        }}
        dica={DICA_DA_SENHA}
        erro={erroDaSenha}
      />
      {erroGeral && (
        <p role="alert" className="text-15 font-semibold text-perda-claro">
          {erroGeral}
        </p>
      )}
      <BotoesDoFormulario
        pendente={pendente}
        rotulo="Criar usuário"
        aoCancelar={() => {
          setSenha("");
          if (podeCancelar) return aoCancelar();
          setNome("");
          setErro(null);
        }}
      />
    </form>
  );
}

function FormularioSenha({
  usuario,
  senhaInicial,
  erroInicial,
  acoes,
  aoCancelar,
  aoSalvar,
}: {
  usuario: UsuarioAdmin;
  senhaInicial?: string;
  erroInicial?: ErroUsuario;
  acoes?: AcoesAdminUsuarios;
  aoCancelar: () => void;
  aoSalvar: () => void;
}) {
  const [senha, setSenha] = useState(senhaInicial ?? "");
  const [erro, setErro] = useState<ErroUsuario | null>(erroInicial ?? null);
  const [pendente, iniciar] = useTransition();
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!senhaInicial) ref.current?.focus({ preventScroll: true });
  }, [senhaInicial]);

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (curta(senha)) return setErro("senha_curta");
    setErro(null);
    if (!acoes) return aoSalvar();
    iniciar(async () => {
      try {
        const r = await acoes.redefinirSenha({ usuarioId: usuario.id, senha });
        if (!r.ok) return setErro(r.erro);
        setSenha("");
        aoSalvar();
      } catch {
        setErro("falha");
      }
    });
  }

  const erroDaSenha = erro === "senha_curta" || erro === "senha_longa" || erro === "senha_repetida" ? MENSAGEM[erro] : undefined;
  const erroGeral = erro === "falha" || erro === "nao_encontrado" ? MENSAGEM[erro] : null;

  return (
    <form noValidate onSubmit={enviar} className="flex flex-col gap-3 rounded-14 border border-borda-controle p-4">
      <p className="text-17 font-bold">Redefinir a senha de {usuario.nome}</p>
      <CampoSenha
        ref={ref}
        rotulo="Nova senha"
        name="nova-senha"
        autoComplete="new-password"
        maxLength={SENHA_MAXIMA}
        altura={56}
        texto={18}
        value={senha}
        onChange={(e) => {
          setSenha(e.target.value);
          if (erroDaSenha) setErro(null);
        }}
        dica={DICA_DA_SENHA}
        erro={erroDaSenha}
      />
      <p className="rounded-12 border border-atencao-borda bg-atencao-fundo px-4 py-3 text-15 leading-snug text-atencao-claro-2">
        Ao salvar, a senha antiga para de funcionar e a pessoa sai dos aparelhos onde estiver.
      </p>
      {erroGeral && (
        <p role="alert" className="text-15 font-semibold text-perda-claro">
          {erroGeral}
        </p>
      )}
      <BotoesDoFormulario
        pendente={pendente}
        rotulo="Salvar senha"
        aoCancelar={() => {
          setSenha("");
          aoCancelar();
        }}
      />
    </form>
  );
}
