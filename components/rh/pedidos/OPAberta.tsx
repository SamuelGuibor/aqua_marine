"use client";

import clsx from "clsx";
import { useState } from "react";

import { Botao, CampoTexto, Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { BarraProgresso } from "@/components/graficos/BarraProgresso";
import { EtapasPedido } from "@/components/graficos/EtapasPedido";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import type { MedidaDoEstoque, OPDoPedido } from "@/lib/consultas/pedidos";
import { atendidosDaOP, progressoDaOP } from "@/lib/dominio/ordens";
import { formatarDataCompleta, formatarMedida, formatarNumero, plural } from "@/lib/formatar";

import { type AcoesPedidos, lerInteiro, mensagemDoErro, novoIdem } from "./acoes";
import { estadoVisivel, etapasDaOP } from "./contas";
import { ErroGeral, PAINEL, Rodape } from "./Formularios";
import { ChipEstadoOP } from "./OrdensDeProducao";

// OP aberta (SCRUM-75 · quadros RH2-Pedidos-*-OS; SCRUM-76 · Registrar expedição). Abre por cima com endereço
// próprio (`?op=OP-00015`): painel de 480 px no PC, 440 no tablet, tela cheia no celular com "‹ Pedidos". O
// cabeçalho (número 34 px + estado) fica parado e o corpo rola. "Registrar expedição" troca o corpo pelo formulário
// (pacotes já preenchidos com o reservado, data de hoje, resumo e confirmação) no mesmo painel.

export type OPAbertaProps = {
  op: OPDoPedido | null;
  medida: MedidaDoEstoque | null;
  /** Hoje (`AAAA-MM-DD`), o padrão da data da expedição. */
  hoje: string;
  acoes: Pick<AcoesPedidos, "registrarExpedicao">;
  aoFechar: () => void;
  aoEditar: (op: OPDoPedido) => void;
  aoSalvar: () => void;
  /** Galeria: já abre no formulário de expedição. */
  expedirInicial?: boolean;
};

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-azulejo-botao px-3 py-1 text-14 font-bold text-texto-2">{children}</span>
  );
}

export function OPAberta(props: OPAbertaProps) {
  const { op, aoFechar } = props;
  return (
    <Sobreposicao
      aberta={op !== null}
      aoFechar={aoFechar}
      titulo={op?.codigo ?? "OP"}
      {...PAINEL}
      classeCorpo="flex flex-col gap-4"
      cabecalho={(idTitulo) => (
        <header
          data-cabecalho-op=""
          className="flex flex-none items-center gap-2.5 border-b border-borda-nav py-1.5 pl-1.5 pr-3 tablet:min-h-[76px] tablet:py-2.5 tablet:pl-5 tablet:pr-3.5"
        >
          <button
            type="button"
            onClick={aoFechar}
            className={clsx(
              "inline-flex h-[48px] flex-none items-center gap-1 rounded-12 pl-1.5 pr-3 text-16 font-semibold text-acao-claro tablet:hidden",
              EFEITO_TOQUE,
            )}
          >
            <Icone nome="voltar" tamanho={22} traco={2.5} />
            Pedidos
          </button>
          <h2 id={idTitulo} className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
            <span className="font-cond text-34 font-extrabold leading-none">{op?.codigo}</span>
            {op && <ChipEstadoOP estado={estadoVisivel(op)} />}
          </h2>
          <button
            type="button"
            onClick={aoFechar}
            aria-label="Fechar"
            className={clsx(
              "hidden h-toque min-w-[44px] flex-none items-center justify-center rounded-12 text-texto tablet:inline-flex",
              EFEITO_TOQUE,
            )}
          >
            <Icone nome="x" tamanho={24} traco={2.2} />
          </button>
        </header>
      )}
    >
      {op && <CorpoOP key={op.id} {...props} op={op} />}
    </Sobreposicao>
  );
}

function CorpoOP({ op, medida, hoje, acoes, aoEditar, aoSalvar, expedirInicial = false }: OPAbertaProps & { op: OPDoPedido }) {
  const [expedindo, setExpedindo] = useState(expedirInicial);
  const atendidos = atendidosDaOP(op);
  if (expedindo) {
    return <FormularioExpedicao op={op} hoje={hoje} acoes={acoes} aoVoltar={() => setExpedindo(false)} aoSalvar={aoSalvar} />;
  }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Chip>{op.cliente ?? "Sem cliente"}</Chip>
        <Chip>
          <Icone nome="calendario" tamanho={15} />
          {op.dataEntrega ? `entrega ${formatarDataCompleta(op.dataEntrega)}` : "sem data de entrega"}
        </Chip>
        {medida && <Chip>{formatarMedida(medida.comprimentoM, "longa")}</Chip>}
      </div>
      <div data-atendidos="" className="flex flex-col gap-2 rounded-14 border border-borda bg-cartao p-4">
        <span className="text-14 font-bold tracking-[.08em] text-texto-apoio">PACOTES ATENDIDOS</span>
        <span className="flex items-baseline gap-2 whitespace-nowrap">
          <b className="font-cond text-56 font-extrabold leading-none">{formatarNumero(atendidos)}</b>
          <span className="font-cond text-32 font-extrabold text-texto-apoio">/ {formatarNumero(op.pedidos)}</span>
        </span>
        <BarraProgresso pct={progressoDaOP(op)} cor="bg-boa" rotulo={`${atendidos} de ${op.pedidos} pacotes atendidos`} />
        <span className="text-15 text-texto-2" title="soma das placas de cada pacote">
          {plural(op.placas, "placa")}
          {op.expedidos > 0 && ` · ${plural(op.expedidos, "pacote expedido", "pacotes expedidos")}`}
        </span>
      </div>
      <EtapasPedido etapas={etapasDaOP(op)} />
      {op.observacao && <p className="rounded-12 border border-borda px-3.5 py-3 text-15 text-texto-2">{op.observacao}</p>}
      <Rodape>
        <Botao variante="secundario" altura={48} icone="editar" onClick={() => aoEditar(op)}>
          Editar
        </Botao>
        <Botao variante="primario" altura={48} icone="pacote" disabled={op.reservados <= 0} onClick={() => setExpedindo(true)}>
          Registrar expedição
        </Botao>
      </Rodape>
    </>
  );
}

function FormularioExpedicao({
  op,
  hoje,
  acoes,
  aoVoltar,
  aoSalvar,
}: {
  op: OPDoPedido;
  hoje: string;
  acoes: Pick<AcoesPedidos, "registrarExpedicao">;
  aoVoltar: () => void;
  aoSalvar: () => void;
}) {
  const [idem] = useState(novoIdem);
  const [pacotes, setPacotes] = useState(String(op.reservados));
  const [dia, setDia] = useState(hoje);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<{ campo: string; texto: string } | null>(null);
  const n = lerInteiro(pacotes);

  function conferir(): boolean {
    if (n === null || n <= 0) setErro({ campo: "pacotes", texto: "Informe um número inteiro maior que zero." });
    else if (n > op.reservados) setErro({ campo: "pacotes", texto: `Só ${plural(op.reservados, "pacote está", "pacotes estão")} reservados para esta OP.` });
    else if (!dia || dia > hoje) setErro({ campo: "data", texto: "Data inválida ou no futuro." });
    else {
      setErro(null);
      return true;
    }
    return false;
  }

  async function confirmar() {
    if (enviando || !conferir()) return;
    setEnviando(true);
    try {
      const r = await acoes.registrarExpedicao({ id: idem, opId: op.id, pacotes: n as number, dia });
      if (r.ok) {
        aoSalvar();
        aoVoltar();
      } else {
        setConfirmando(false);
        setErro(mensagemDoErro(r.erro));
      }
    } catch {
      setErro({ campo: "geral", texto: "Não foi possível registrar. Confira a conexão e tente de novo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div data-expedicao="" className="flex flex-1 flex-col gap-4">
      <h3 className="text-20 font-bold">Registrar expedição</h3>
      <p className="text-15 text-texto-2">
        {plural(op.reservados, "pacote reservado", "pacotes reservados")} e ainda não expedidos. A saída baixa o estoque e não se desfaz.
      </p>
      <ErroGeral texto={erro?.campo === "geral" ? erro.texto : undefined} />
      <CampoTexto
        rotulo="Pacotes que saem"
        inputMode="numeric"
        value={pacotes}
        onChange={(e) => {
          setPacotes(e.target.value);
          setConfirmando(false);
        }}
        erro={erro?.campo === "pacotes" ? erro.texto : undefined}
        altura="toque"
      />
      <CampoTexto
        rotulo="Data da saída"
        type="date"
        max={hoje}
        value={dia}
        onChange={(e) => {
          setDia(e.target.value);
          setConfirmando(false);
        }}
        erro={erro?.campo === "data" ? erro.texto : undefined}
        altura="toque"
      />
      {confirmando && n !== null && (
        <p data-resumo-expedicao="" className="rounded-12 border border-borda-acao bg-acao-fundo-dica px-3.5 py-3 text-15 text-acao-claro-2">
          Saída de {plural(n, "pacote")} da {op.codigo} em {formatarDataCompleta(dia)}. Confirma?
        </p>
      )}
      <Rodape>
        <Botao variante="contorno" altura={48} onClick={aoVoltar} disabled={enviando}>
          Cancelar
        </Botao>
        {confirmando ? (
          <Botao variante="primario" altura={48} carregando={enviando} onClick={() => void confirmar()}>
            Confirmar expedição
          </Botao>
        ) : (
          <Botao variante="primario" altura={48} onClick={() => conferir() && setConfirmando(true)}>
            Revisar expedição
          </Botao>
        )}
      </Rodape>
    </div>
  );
}
