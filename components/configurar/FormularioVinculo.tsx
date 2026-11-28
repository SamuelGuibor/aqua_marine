"use client";

import clsx from "clsx";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";

import { Botao, CampoTexto } from "@/components/base";
import { codigoTemFormato, normalizarCodigo } from "@/lib/dominio/tablets";

import { LeitorQr } from "./LeitorQr";
import type { InicioDoFormulario, SituacaoDoFormulario, VinculoDoAparelho } from "./tipos";

// Formulário "Vincular este tablet" (SCRUM-42): ID digitado, colado ou lido do QR da tela do admin.
// O formato só muda a aparência ("pronto"); quem decide se o ID vale é a rota /api/tablet/vincular.

const MENSAGEM: Partial<Record<SituacaoDoFormulario, string>> = {
  erro: "ID vazio, incompleto ou não encontrado. Confira com o administrador se o tablet foi criado.",
  sem_conexao: "Sem conexão. O vínculo precisa de internet.",
  muitas_tentativas: "Muitas tentativas. Aguarde alguns minutos.",
  falha: "Não foi possível vincular agora. Tente de novo.",
  camera_negada: "Não foi possível abrir a câmera. Digite ou cole o ID.",
};

const DICA = "O administrador cria o tablet em Admin › Tablets e passa o ID para você.";

/** O ID dentro do texto lido do QR (o QR do admin traz só o ID, mas um texto maior também serve). */
function codigoDoQr(texto: string): string {
  const normalizado = normalizarCodigo(texto);
  return normalizado.match(/TAB-[A-Z]{4}-\d{2,}/)?.[0] ?? normalizado.slice(0, 40);
}

type RespostaVincular = { tablet?: VinculoDoAparelho & { id: string } };

export type FormularioVinculoProps = {
  inicio?: InicioDoFormulario;
  /** Põe o foco no campo ao aparecer (depois de "Usar outro ID"). */
  focar?: boolean;
  aoVincular: (vinculo: VinculoDoAparelho) => void;
};

export function FormularioVinculo({ inicio, focar, aoVincular }: FormularioVinculoProps) {
  const router = useRouter();
  const [codigo, setCodigo] = useState(inicio?.codigo ?? "");
  const [situacao, setSituacao] = useState<SituacaoDoFormulario>(inicio?.situacao ?? "livre");
  const [camera, setCamera] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const botaoVincular = useRef<HTMLButtonElement>(null);
  const botaoQr = useRef<HTMLButtonElement>(null);
  const idCampo = useId();
  const idMensagem = `${idCampo}-mensagem`;

  const pronto = codigoTemFormato(normalizarCodigo(codigo));
  const vinculando = situacao === "vinculando";
  const mensagem = MENSAGEM[situacao];

  useEffect(() => {
    if (focar) campo.current?.focus();
  }, [focar]);

  function digitar(valor: string) {
    setCodigo(valor.toUpperCase());
    if (!vinculando) setSituacao("livre");
  }

  async function colar() {
    try {
      const texto = (await navigator.clipboard.readText()).trim();
      if (!texto) throw new Error("vazia");
      setCodigo(texto.toUpperCase());
      setSituacao("livre");
    } catch {
      // Sem permissão, sem a API ou área de transferência vazia: a pessoa cola no campo.
      campo.current?.focus();
    }
  }

  async function vincular(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (vinculando) return;
    const normalizado = normalizarCodigo(codigo);
    if (!codigoTemFormato(normalizado)) {
      setSituacao("erro");
      return;
    }
    if (navigator.onLine === false) {
      setSituacao("sem_conexao");
      return;
    }

    setSituacao("vinculando");
    let resposta: Response;
    try {
      resposta = await fetch("/api/tablet/vincular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo: normalizado }),
        cache: "no-store",
      });
    } catch {
      setSituacao("sem_conexao");
      return;
    }

    if (resposta.ok) {
      const corpo = (await resposta.json().catch(() => null)) as RespostaVincular | null;
      if (corpo?.tablet) {
        const { nome, codigo: codigoDoCadastro, setorId, setorNome } = corpo.tablet;
        aoVincular({ nome, codigo: codigoDoCadastro, setorId, setorNome });
        return;
      }
      setSituacao("falha");
      return;
    }
    if (resposta.status === 401) {
      router.replace("/entrar");
      return;
    }
    setSituacao(
      resposta.status === 404 ? "erro" : resposta.status === 429 ? "muitas_tentativas" : "falha",
    );
  }

  return (
    <section
      aria-label="Vincular este tablet"
      className="order-first flex flex-col gap-4 rounded-20 border border-borda bg-cartao p-5 tablet:gap-5 tablet:p-8 largo:order-none largo:w-[560px] largo:shrink-0 largo:self-start"
    >
      <form noValidate onSubmit={vincular} className="flex flex-col gap-4 tablet:gap-5">
        <div className="flex flex-col gap-2.5">
          <label htmlFor={idCampo} className="text-18 font-bold tablet:text-20">
            ID do tablet
          </label>
          <div className="flex gap-2.5">
            <CampoTexto
              ref={campo}
              id={idCampo}
              name="codigo"
              value={codigo}
              onChange={(evento) => digitar(evento.target.value)}
              placeholder="Ex.: TAB-MONT-01"
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-describedby={idMensagem}
              altura={60}
              texto={20}
              className="flex-1"
              classeCaixa={clsx(
                "!ring-2 tablet:h-[72px] largo:h-[64px]",
                situacao === "erro"
                  ? "!ring-perda-erro-campo"
                  : pronto
                    ? "!ring-acao-selecao"
                    : "!ring-borda-controle",
              )}
              classeEntrada="font-semibold tracking-[.04em] placeholder:font-medium placeholder:tracking-normal tablet:text-24 largo:text-22"
            />
            <Botao
              variante="secundario"
              altura={60}
              texto={17}
              onClick={colar}
              className="shrink-0 !px-4 tablet:min-h-[72px] tablet:!px-6 tablet:text-18 largo:min-h-[64px] largo:!px-5"
            >
              Colar
            </Botao>
          </div>
          {mensagem ? (
            <p id={idMensagem} role="alert" className="text-16 font-semibold leading-snug text-perda-claro">
              {mensagem}
            </p>
          ) : (
            <p id={idMensagem} className="text-15 leading-snug text-texto-apoio">
              {DICA}
            </p>
          )}
        </div>

        <Botao
          ref={botaoVincular}
          type="submit"
          altura={60}
          texto={19}
          larguraTotal
          carregando={vinculando}
          className={clsx(
            "tablet:min-h-[72px] tablet:text-20 largo:min-h-[64px]",
            !pronto && "!bg-fundo-trilho !text-texto-desabilitado",
          )}
        >
          {vinculando ? "Vinculando…" : "Vincular tablet"}
        </Botao>
      </form>

      <div className="flex items-center gap-3 text-15 text-texto-apoio">
        <span aria-hidden="true" className="h-px flex-1 bg-borda" />
        ou
        <span aria-hidden="true" className="h-px flex-1 bg-borda" />
      </div>

      <Botao
        ref={botaoQr}
        variante="contorno"
        altura={56}
        texto={17}
        icone="qr"
        tamanhoIcone={22}
        larguraTotal
        disabled={vinculando}
        onClick={() => setCamera(true)}
        className="tablet:text-18"
      >
        Escanear QR code da tela do admin
      </Botao>

      {camera && (
        <LeitorQr
          aoLer={(texto) => {
            setCamera(false);
            setCodigo(codigoDoQr(texto));
            setSituacao("livre");
            // O botão, e não o campo: no tablet o foco no campo abriria o teclado por cima.
            requestAnimationFrame(() => botaoVincular.current?.focus());
          }}
          aoFalhar={() => {
            setCamera(false);
            setSituacao("camera_negada");
            requestAnimationFrame(() => botaoQr.current?.focus());
          }}
          aoCancelar={() => {
            setCamera(false);
            requestAnimationFrame(() => botaoQr.current?.focus());
          }}
        />
      )}
    </section>
  );
}
