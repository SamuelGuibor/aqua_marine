"use client";

import { unstable_rethrow } from "next/navigation";
import { type FocusEvent, type FormEvent, startTransition, useActionState, useEffect, useRef, useState } from "react";

import { Botao, CampoSenha, Icone } from "@/components/base";

// Formulário da tela Entrar (SCRUM-35): senha → Server Action `entrar` (lib/acoes/acesso.ts).
// Senha certa: a ação redireciona para /area (o redirect volta como erro de navegação e é repassado).
// Senha errada ou vazia, muitas tentativas e sem conexão viram mensagem embaixo do campo.

/** O que a ação `entrar` devolve: nada quando redireciona. */
export type ResultadoDaAcaoEntrar = { erro: "senha_incorreta" | "muitas_tentativas" } | undefined;

/** Mesma assinatura de `entrar` em lib/acoes/acesso.ts. */
export type AcaoEntrar = (anterior: ResultadoDaAcaoEntrar, dados: FormData) => Promise<ResultadoDaAcaoEntrar>;

export type ErroEntrar = "senha_incorreta" | "muitas_tentativas" | "sem_conexao";

/** Só para a galeria: mostra um estado parado, sem enviar nada. */
export type ExemploEntrar = { erro?: ErroEntrar; enviando?: boolean };

export type FormularioEntrarProps = {
  /** A Server Action. Sem ela (galeria), enviar mostra o erro de senha depois de um instante. */
  acao?: AcaoEntrar;
  exemplo?: ExemploEntrar;
};

type Estado = { erro: ErroEntrar | null; tentativa: number };

const MENSAGEM: Record<ErroEntrar, string> = {
  senha_incorreta: "Senha incorreta. Confira e tente de novo.",
  muitas_tentativas: "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
  sem_conexao: "Sem conexão. Confira o Wi-Fi e tente de novo.",
};

const semRede = () => typeof navigator !== "undefined" && navigator.onLine === false;

/** Galeria: finge a ida ao servidor. */
const acaoDeExemplo: AcaoEntrar = () =>
  new Promise((pronto) => setTimeout(() => pronto({ erro: "senha_incorreta" }), 600));

export function FormularioEntrar({ acao = acaoDeExemplo, exemplo }: FormularioEntrarProps) {
  const campo = useRef<HTMLInputElement>(null);
  // Dois toques seguidos: o segundo chega antes do `pendente` virar true na tela.
  const enviando = useRef(false);

  const [estado, despachar, pendente] = useActionState<Estado, FormData>(
    async (anterior, dados) => {
      const tentativa = anterior.tentativa + 1;
      try {
        if (semRede()) return { erro: "sem_conexao", tentativa };
        // Campo vazio não gasta tentativa no servidor.
        if (!String(dados.get("senha") ?? "")) return { erro: "senha_incorreta", tentativa };
        const resultado = await acao(undefined, dados);
        return { erro: resultado?.erro ?? null, tentativa };
      } catch (erro) {
        // O redirect para /area (senha certa) chega aqui como erro de navegação: segue adiante.
        unstable_rethrow(erro);
        // Falha de rede no meio da ação (fetch recusado) ou o aparelho caiu da rede.
        if (erro instanceof TypeError || semRede()) return { erro: "sem_conexao", tentativa };
        throw erro;
      } finally {
        enviando.current = false;
      }
    },
    { erro: exemplo?.erro ?? null, tentativa: 0 },
  );

  // Digitar apaga a mensagem da última tentativa.
  const [apagadaNa, setApagadaNa] = useState(-1);
  const erro = apagadaNa === estado.tentativa ? null : estado.erro;
  const ocupado = pendente || Boolean(exemplo?.enviando);

  // Senha errada: campo limpo e com foco.
  useEffect(() => {
    if (estado.tentativa === 0 || estado.erro !== "senha_incorreta" || !campo.current) return;
    campo.current.value = "";
    campo.current.focus();
  }, [estado]);

  function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando.current || ocupado) return;
    enviando.current = true;
    const dados = new FormData(evento.currentTarget);
    startTransition(() => despachar(dados));
  }

  // Tablet com teclado virtual: o campo centralizado pode ficar embaixo do teclado.
  function aoFocar(evento: FocusEvent<HTMLInputElement>) {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const alvo = evento.currentTarget;
    setTimeout(() => alvo.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
  }

  const mensagemFora = erro && erro !== "senha_incorreta" ? MENSAGEM[erro] : null;

  return (
    <form
      noValidate
      onSubmit={aoEnviar}
      aria-busy={ocupado || undefined}
      className="flex flex-col gap-5 rounded-20 border border-borda bg-cartao p-6 tablet:gap-[22px] tablet:p-8"
    >
      <h2 className="font-cond text-30 font-extrabold leading-none tablet:text-34">Entrar</h2>

      <CampoSenha
        ref={campo}
        id="senha"
        name="senha"
        rotulo="Senha de acesso"
        placeholder="Digite a senha"
        autoComplete="current-password"
        enterKeyHint="go"
        readOnly={ocupado}
        onFocus={aoFocar}
        onChange={() => setApagadaNa(estado.tentativa)}
        altura={60}
        classeCaixa="tablet:h-[68px] largo:h-[60px]"
        classeEntrada="tablet:text-21 largo:text-19"
        classeOlho="tablet:h-14 tablet:w-14 largo:h-12 largo:w-12"
        erro={erro === "senha_incorreta" ? <span role="alert">{MENSAGEM.senha_incorreta}</span> : undefined}
      />

      {mensagemFora && (
        <p role="alert" className="-mt-2 flex items-start gap-2 text-15 font-semibold leading-snug text-atencao-claro">
          <Icone nome={erro === "sem_conexao" ? "wifi" : "alerta"} tamanho={18} className="mt-px" />
          <span>{mensagemFora}</span>
        </p>
      )}

      <Botao
        type="submit"
        larguraTotal
        altura={60}
        carregando={ocupado}
        iconeDepois={ocupado ? undefined : "seta-direita"}
        tamanhoIcone={22}
        className="tablet:min-h-[68px] tablet:text-21 largo:min-h-[60px] largo:text-19"
      >
        {ocupado ? "Entrando…" : "Entrar"}
      </Botao>

      <p className="text-center text-15 leading-snug text-texto-apoio">Esqueceu a senha? Peça ao administrador.</p>
    </form>
  );
}
