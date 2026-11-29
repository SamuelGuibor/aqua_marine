"use client";

import clsx from "clsx";
import { type ReactNode, useId, useState } from "react";

import { Botao, EstadoVazio } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import type { DadosPausasRH, PausaRH } from "@/lib/consultas/pausas-rh";
import { formatarTempoParado, minutosDaPausa } from "@/lib/dominio/pausas-resumo";
import { formatarHora } from "@/lib/formatar";
import { COR_SETOR } from "@/lib/graficos/cores";
import { type EntradaClassificar, LIMITE_DESCRICAO_RH } from "@/lib/validacao/pausas-rh";

import { motivosDoSetor, NOME_SETOR, podeSalvarClassificacao } from "./contas";

// Painel "Classificar parada" (SCRUM-78), quadros RH2-Pausas-Classificar e RH2-Pausas-Celular-Classificar. Lateral
// direita de 480 no PC (440 no tablet, sem quadro), tela cheia com "‹ Pausas" no celular; cabeçalho e rodapé parados,
// só o corpo rola. Parada sem motivo abre sem categoria; já classificada abre com a escolha atual (reclassificar).
// "Salvar motivo" só com categoria e, se ela tem lista para o setor, motivo. Fechar (X, fundo, Cancelar, ‹ Pausas,
// Esc) descarta a escolha: a próxima abertura recomeça do banco.

export type ResultadoSalvar = { ok: true } | { ok: false; erro: string };

export type PainelClassificarProps = {
  dados: DadosPausasRH;
  /** `?classificar=<id>`; `null` = fechado. */
  pausaId: string | null;
  aoFechar: () => void;
  /** Server Action (a página); sem ela (galeria) o Salvar só fecha. */
  aoSalvar?: (entrada: EntradaClassificar) => Promise<ResultadoSalvar>;
  /** Galeria: começa com esta escolha marcada. */
  escolhaInicial?: { categoriaId: string | null; motivoId: string | null };
};

const MENSAGEM: Record<string, string> = {
  em_andamento: "Esta pausa ainda está em andamento: o operador informa o motivo no tablet.",
  nao_encontrada: "Esta parada não existe mais.",
  motivo_invalido: "Este motivo foi desativado. Escolha outro.",
  categoria_invalida: "Esta categoria não está mais ativa.",
  motivo_obrigatorio: "Escolha o motivo.",
  descricao_longa: `A descrição passa de ${LIMITE_DESCRICAO_RH} caracteres.`,
};

function Pilula({ texto, cor, marcada, aoTocar }: { texto: string; cor?: string; marcada: boolean; aoTocar: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={marcada}
      onClick={aoTocar}
      className={clsx(
        "h-toque inline-flex items-center gap-2 rounded-full border px-3.5 text-15 font-semibold",
        marcada ? "border-acao-selecao bg-cartao-selecionado text-texto" : "border-borda-controle bg-fundo text-texto-2",
        EFEITO_TOQUE,
      )}
    >
      {cor && <i aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: cor }} />}
      {texto}
    </button>
  );
}

const Etiqueta = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-borda bg-fundo px-2.5 py-1 text-14 text-texto-2">
    {children}
  </span>
);

function useFormulario({ dados, p, aoFechar, aoSalvar, escolhaInicial }: Omit<PainelClassificarProps, "pausaId"> & { p: PausaRH }) {
  const idDescricao = useId();
  const inicial = escolhaInicial ?? { categoriaId: p.categoriaId, motivoId: p.motivoId };
  const [categoriaId, setCategoria] = useState<string | null>(inicial.categoriaId);
  const [motivoId, setMotivo] = useState<string | null>(inicial.motivoId);
  const [descricao, setDescricao] = useState(p.descricaoRh ?? "");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const categoria = dados.config.categorias.find((c) => c.id === categoriaId);
  const motivos = categoria ? motivosDoSetor(categoria, p.setorId) : [];
  const pode = podeSalvarClassificacao(categoria, motivoId, p.setorId) && descricao.trim().length <= LIMITE_DESCRICAO_RH;

  async function salvar() {
    if (!pode || !categoria) return;
    if (!aoSalvar) return aoFechar();
    setSalvando(true);
    setErro(null);
    try {
      const r = await aoSalvar({ pausaId: p.id, categoriaId: categoria.id, motivoId, descricao: descricao.trim() || null });
      if (r.ok) aoFechar();
      else setErro(MENSAGEM[r.erro] ?? "Não foi possível salvar. Tente de novo.");
    } catch {
      setErro("Não foi possível salvar. Confira a conexão e tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  const quando = p.fim ? `${formatarHora(p.inicio)}–${formatarHora(p.fim)}` : formatarHora(p.inicio);
  const rodape = (
    <>
      <Botao variante="secundario" altura={48} onClick={aoFechar}>
        Cancelar
      </Botao>
      <Botao variante="primario" altura={48} disabled={!pode} carregando={salvando} onClick={salvar} data-salvar-motivo="">
        Salvar motivo
      </Botao>
    </>
  );

  return { rodape, corpo: (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2" data-parada="">
        <Etiqueta>
          <i aria-hidden="true" className="inline-block size-2.5 rounded-3" style={{ background: COR_SETOR[p.setorId] }} />
          {NOME_SETOR[p.setorId]}
        </Etiqueta>
        <Etiqueta>{quando}</Etiqueta>
        <Etiqueta>{formatarTempoParado(minutosDaPausa(p, new Date(dados.atualizadoEm)))}</Etiqueta>
      </div>
      {p.descricao && <p className="text-15 text-texto-apoio">Operador: “{p.descricao}”</p>}
      <div className="flex flex-col gap-2.5">
        <span id={`${idDescricao}-cat`} className="text-14 font-bold tracking-[.08em] text-texto-apoio">
          CATEGORIA
        </span>
        <div role="group" aria-labelledby={`${idDescricao}-cat`} className="flex flex-wrap gap-2">
          {dados.config.categorias.map((c) => (
            <Pilula
              key={c.id}
              texto={c.nome}
              cor={c.cor}
              marcada={c.id === categoriaId}
              aoTocar={() => {
                setCategoria(c.id);
                setMotivo(null);
              }}
            />
          ))}
        </div>
      </div>
      {categoria && motivos.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <span id={`${idDescricao}-mot`} className="text-14 font-bold tracking-[.08em] text-texto-apoio">
            {categoria.pergunta ?? "QUAL MOTIVO?"}
          </span>
          <div role="group" aria-labelledby={`${idDescricao}-mot`} className="flex flex-wrap gap-2">
            {motivos.map((m) => (
              <Pilula key={m.id} texto={m.nome} marcada={m.id === motivoId} aoTocar={() => setMotivo(m.id)} />
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <label htmlFor={idDescricao} className="text-14 font-bold tracking-[.08em] text-texto-apoio">
          DESCRIÇÃO · OPCIONAL
        </label>
        <textarea
          id={idDescricao}
          value={descricao}
          maxLength={LIMITE_DESCRICAO_RH}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder="Ex.: conversado com o operador às 10:10"
          rows={3}
          className="w-full resize-none rounded-12 border border-borda-controle bg-fundo px-3.5 py-3 text-16 text-texto placeholder:text-texto-placeholder"
        />
        <span className="self-end text-14 text-texto-apoio">
          {descricao.length}/{LIMITE_DESCRICAO_RH}
        </span>
      </div>
      <p className="text-15 text-texto-apoio">Fica marcada como “classificada pelo RH” no registro e entra no tempo do motivo escolhido.</p>
      {erro && (
        <p role="alert" className="rounded-12 border border-perda-borda bg-perda-fundo px-3.5 py-2.5 text-15 font-semibold text-perda-claro">
          {erro}
        </p>
      )}
    </div>
  ) };
}

/** Os pedaços do painel (corpo e rodapé) dependem do mesmo estado: um componente monta os dois. */
function PainelAberto(props: Omit<PainelClassificarProps, "pausaId"> & { p: PausaRH }) {
  const { corpo, rodape } = useFormulario(props);
  return (
    <Sobreposicao
      aberta
      aoFechar={props.aoFechar}
      titulo="Classificar parada"
      forma="painel"
      largura={440}
      className="pc:w-[480px]"
      rotuloVoltar="Pausas"
      rodape={rodape}
    >
      {corpo}
    </Sobreposicao>
  );
}

export function PainelClassificar({ dados, pausaId, aoFechar, aoSalvar, escolhaInicial }: PainelClassificarProps) {
  if (!pausaId) return null;
  const p = dados.pausas.find((x) => x.id === pausaId);
  if (!p) {
    return (
      <Sobreposicao aberta aoFechar={aoFechar} titulo="Classificar parada" largura={440} className="pc:w-[480px]" rotuloVoltar="Pausas">
        <EstadoVazio icone="pausa" texto="Parada não encontrada" detalhe="Ela pode ser de um dia fora de hoje, ontem e do mês." />
      </Sobreposicao>
    );
  }
  // key: outra parada (ou reabrir) recomeça a escolha.
  return <PainelAberto key={p.id} dados={dados} p={p} aoFechar={aoFechar} aoSalvar={aoSalvar} escolhaInicial={escolhaInicial} />;
}
