"use client";

import clsx from "clsx";
import { type KeyboardEvent, useId, useState } from "react";

import { Botao, Icone } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import type { CategoriaRH, DadosPausasRH } from "@/lib/consultas/pausas-rh";
import type { SetorId } from "@/lib/dominio/tablets";
import { COR_SETOR } from "@/lib/graficos/cores";
import { type EntradaMotivosERegras, LIMITE_NOME_MOTIVO, MINUTOS_AVISO } from "@/lib/validacao/pausas-rh";

import { LISTA_UNICA, motivosDoSetor, NOME_CURTO, NOME_SETOR, SETORES, semLista } from "./contas";
import type { ResultadoSalvar } from "./PainelClassificar";

// Painel "Motivos e regras" (SCRUM-79), quadros RH2-Pausas-Motivos, -Tablet-Motivos e -Celular-Motivos. Lateral de
// 480 do tablet para cima; tela cheia com "‹ Voltar" no celular. Tudo fica em rascunho no painel: os minutos do aviso
// (5 a 60, de 5 em 5), os motivos novos ("+ motivo", no fim da lista) e os marcados para desativar (tocar na pílula;
// tocar de novo desfaz). "Salvar" grava tudo de uma vez e fecha com "Regras salvas"; X, fundo, Esc e "‹ Voltar"
// descartam o rascunho (a próxima abertura recomeça do banco).

export type RascunhoMotivos = {
  minutos: Record<SetorId, number>;
  novos: { chave: string; categoriaId: string; setorId: SetorId | null; nome: string }[];
  desativar: string[];
};

export type PainelMotivosProps = {
  dados: DadosPausasRH;
  aberto: boolean;
  aoFechar: () => void;
  /** Server Action (a página); sem ela (galeria) o Salvar só fecha. */
  aoSalvar?: (entrada: EntradaMotivosERegras) => Promise<ResultadoSalvar>;
  /** Depois de salvar: a confirmação na tela. */
  aoSalvo?: (mensagem: string) => void;
  /** Galeria. */
  setorInicial?: SetorId;
  rascunhoInicial?: Partial<RascunhoMotivos>;
  campoInicial?: string | null;
};

const MENSAGEM: Record<string, string> = {
  nome_repetido: "Já existe um motivo ativo com esse nome nesta categoria.",
  minutos_invalidos: "Os minutos vão de 5 a 60, de 5 em 5.",
  motivo_nao_encontrado: "Um dos motivos já foi desativado por outra pessoa. Feche e abra de novo.",
};

const igualNome = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function Stepper({ setor, valor, aoMudar }: { setor: SetorId; valor: number; aoMudar: (v: number) => void }) {
  const botao = clsx(
    "inline-flex size-12 shrink-0 items-center justify-center rounded-12 border border-borda-controle bg-azulejo-botao text-texto tablet:size-11",
    EFEITO_TOQUE,
  );
  return (
    <div className="flex items-center justify-between gap-3 rounded-12 border border-borda bg-fundo px-3.5 py-2.5" data-regra={setor}>
      <span className="inline-flex min-w-0 items-center gap-2 text-16 font-semibold">
        <i aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-3" style={{ background: COR_SETOR[setor] }} />
        <span className="min-w-0 truncate">{NOME_SETOR[setor]}</span>
      </span>
      <span className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Menos 5 minutos na ${NOME_SETOR[setor]}`}
          disabled={valor <= MINUTOS_AVISO.minimo}
          onClick={() => aoMudar(Math.max(MINUTOS_AVISO.minimo, valor - MINUTOS_AVISO.passo))}
          className={botao}
        >
          <Icone nome="menos" tamanho={22} traco={2.5} />
        </button>
        <b aria-live="polite" data-minutos="" className="min-w-[78px] text-center font-cond text-26 font-extrabold leading-none">
          {valor} min
        </b>
        <button
          type="button"
          aria-label={`Mais 5 minutos na ${NOME_SETOR[setor]}`}
          disabled={valor >= MINUTOS_AVISO.maximo}
          onClick={() => aoMudar(Math.min(MINUTOS_AVISO.maximo, valor + MINUTOS_AVISO.passo))}
          className={botao}
        >
          <Icone nome="mais" tamanho={22} traco={2.5} />
        </button>
      </span>
    </div>
  );
}

function useRascunho({ dados, aoFechar, aoSalvar, aoSalvo, setorInicial, rascunhoInicial, campoInicial }: Omit<PainelMotivosProps, "aberto">) {
  const [setor, setSetor] = useState<SetorId>(setorInicial ?? "inj");
  const [minutos, setMinutos] = useState<Record<SetorId, number>>({ ...dados.config.minutos, ...rascunhoInicial?.minutos });
  const [novos, setNovos] = useState<RascunhoMotivos["novos"]>(rascunhoInicial?.novos ?? []);
  const [desativar, setDesativar] = useState<string[]>(rascunhoInicial?.desativar ?? []);
  const [campo, setCampo] = useState<string | null>(campoInicial ?? null);
  const [nome, setNome] = useState("");
  const [erroCampo, setErroCampo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const setorDoNovo = (c: CategoriaRH): SetorId | null => (LISTA_UNICA.has(c.id) ? null : setor);
  const visiveis = (c: CategoriaRH) => novos.filter((n) => n.categoriaId === c.id && (n.setorId === null || n.setorId === setor));

  function acrescentar(c: CategoriaRH) {
    const limpo = nome.trim();
    if (!limpo) return setErroCampo("Escreva o nome do motivo.");
    const existentes = [
      ...motivosDoSetor(c, setor).filter((m) => !desativar.includes(m.id)).map((m) => m.nome),
      ...visiveis(c).map((n) => n.nome),
      // Na lista única, o nome não pode repetir em nenhum setor.
      ...(LISTA_UNICA.has(c.id) ? c.motivos.filter((m) => !desativar.includes(m.id)).map((m) => m.nome) : []),
    ];
    if (existentes.some((e) => igualNome(e, limpo))) return setErroCampo("Já existe um motivo com esse nome.");
    setNovos((l) => [...l, { chave: `${c.id}-${Date.now()}-${l.length}`, categoriaId: c.id, setorId: setorDoNovo(c), nome: limpo }]);
    setNome("");
    setCampo(null);
    setErroCampo(null);
  }

  async function salvar() {
    const entrada: EntradaMotivosERegras = {
      minutos: Object.fromEntries(SETORES.filter((s) => minutos[s] !== dados.config.minutos[s]).map((s) => [s, minutos[s]])),
      novos: novos.map(({ categoriaId, setorId, nome: n }) => ({ categoriaId, setorId, nome: n })),
      desativar,
    };
    if (!aoSalvar) {
      aoSalvo?.("Regras salvas");
      return aoFechar();
    }
    setSalvando(true);
    setErro(null);
    try {
      const r = await aoSalvar(entrada);
      if (r.ok) {
        aoSalvo?.("Regras salvas");
        aoFechar();
      } else setErro(MENSAGEM[r.erro] ?? "Não foi possível salvar. Tente de novo.");
    } catch {
      setErro("Não foi possível salvar. Confira a conexão e tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return {
    setor, setSetor, minutos, setMinutos, novos, setNovos, desativar, setDesativar, campo, setCampo, nome, setNome,
    erroCampo, setErroCampo, erro, salvando, visiveis, acrescentar, salvar,
  };
}

function Categoria({ c, r }: { c: CategoriaRH; r: ReturnType<typeof useRascunho> }) {
  const idCampo = useId();
  const lista = motivosDoSetor(c, r.setor);
  const novos = r.visiveis(c);
  const abrirCampo = r.campo === c.id;
  const teclas = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      r.acrescentar(c);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      r.setCampo(null);
    }
  };
  return (
    <div className="flex flex-col gap-2.5 border-t border-borda-nav pt-3.5" data-categoria={c.id}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <i aria-hidden="true" className="inline-block size-3 shrink-0 rounded-3" style={{ background: c.cor }} />
        <span className="text-16 font-bold">{c.nome}</span>
        <span
          className={clsx(
            "rounded-full border px-2 py-0.5 text-14",
            c.planejada ? "border-borda-forte text-texto-2" : "border-borda text-texto-apoio",
          )}
        >
          {c.planejada ? "planejada" : "conta como parada"}
        </span>
      </div>
      {semLista(c) ? (
        <p className="text-15 text-texto-apoio">sem lista · o operador escreve na descrição</p>
      ) : (
        <div className="flex flex-wrap gap-2" role="group" aria-label={`Motivos de ${c.nome}`}>
          {lista.map((m) => {
            const sai = r.desativar.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={sai}
                aria-label={sai ? `${m.nome}: será desativado. Tocar para manter` : `Desativar ${m.nome}`}
                title={sai ? "Será desativado ao salvar" : "Tocar para desativar"}
                onClick={() => r.setDesativar((l) => (sai ? l.filter((x) => x !== m.id) : [...l, m.id]))}
                className={clsx(
                  "h-toque inline-flex items-center gap-2 rounded-full border px-3.5 text-15 font-semibold",
                  sai ? "border-dashed border-perda-borda text-perda-claro line-through" : "border-borda-controle bg-fundo text-texto-2",
                  EFEITO_TOQUE,
                )}
              >
                {m.nome}
                <Icone nome={sai ? "atualizar" : "x"} tamanho={16} className="text-texto-apoio" />
              </button>
            );
          })}
          {novos.map((n) => (
            <button
              key={n.chave}
              type="button"
              aria-label={`${n.nome} (novo): tocar para tirar`}
              onClick={() => r.setNovos((l) => l.filter((x) => x.chave !== n.chave))}
              className={clsx(
                "h-toque inline-flex items-center gap-2 rounded-full border border-acao-selecao bg-cartao-selecionado px-3.5 text-15 font-semibold text-texto",
                EFEITO_TOQUE,
              )}
            >
              {n.nome}
              <span className="text-14 font-semibold text-acao-claro">novo</span>
              <Icone nome="x" tamanho={16} className="text-texto-apoio" />
            </button>
          ))}
          {!abrirCampo && (
            <button
              type="button"
              onClick={() => {
                r.setCampo(c.id);
                r.setNome("");
                r.setErroCampo(null);
              }}
              data-mais-motivo={c.id}
              className={clsx(
                "h-toque inline-flex items-center gap-1.5 rounded-full border border-dashed border-borda-forte px-3.5 text-15 font-semibold text-acao-claro",
                EFEITO_TOQUE,
              )}
            >
              <Icone nome="mais" tamanho={16} traco={2.5} />
              motivo
            </button>
          )}
        </div>
      )}
      {abrirCampo && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={idCampo} className="text-14 font-semibold text-texto-apoio">
            Novo motivo em {c.nome}
            {LISTA_UNICA.has(c.id) ? " (vale para os três setores)" : ` · ${NOME_SETOR[r.setor]}`}
          </label>
          <div className="flex gap-2">
            <input
              id={idCampo}
              autoFocus
              value={r.nome}
              maxLength={LIMITE_NOME_MOTIVO}
              onChange={(e) => {
                r.setNome(e.target.value);
                r.setErroCampo(null);
              }}
              onKeyDown={teclas}
              placeholder="Nome do motivo"
              aria-invalid={r.erroCampo ? true : undefined}
              className="h-toque min-w-0 flex-1 rounded-12 border border-borda-controle bg-fundo px-3.5 text-16 text-texto placeholder:text-texto-placeholder"
            />
            <Botao variante="secundario" onClick={() => r.acrescentar(c)}>
              Acrescentar
            </Botao>
            <Botao variante="texto" soIcone aria-label="Cancelar o motivo novo" icone="x" onClick={() => r.setCampo(null)} />
          </div>
          {r.erroCampo && (
            <span role="alert" className="text-14 font-semibold text-perda-claro">
              {r.erroCampo}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function Conteudo(props: Omit<PainelMotivosProps, "aberto">) {
  const r = useRascunho(props);
  const idSetor = useId();
  return (
    <Sobreposicao
      aberta
      aoFechar={props.aoFechar}
      titulo={
        <>
          <Icone nome="engrenagem" tamanho={24} className="mr-2.5 hidden align-[-3px] text-texto-apoio tablet:inline-block" />
          Motivos e regras
        </>
      }
      forma="painel"
      largura={480}
      rotuloVoltar="Voltar"
      classeCorpo="flex flex-col gap-5"
      rodape={
        <>
          <span className="mr-auto hidden text-14 text-texto-apoio tablet:inline">Só o RH altera · vai para os tablets</span>
          <Botao variante="primario" altura={48} carregando={r.salvando} onClick={r.salvar} data-salvar-regras="">
            Salvar
          </Botao>
        </>
      }
    >
      <section aria-labelledby={`${idSetor}-aviso`} className="flex flex-col gap-2.5">
        <h3 id={`${idSetor}-aviso`} className="text-14 font-bold tracking-[.08em] text-texto-apoio">
          AVISO DE PARADA
        </h3>
        <p className="text-15 text-texto-apoio">Minutos sem contar até o tablet avisar que o setor parou.</p>
        {SETORES.map((s) => (
          <Stepper key={s} setor={s} valor={r.minutos[s]} aoMudar={(v) => r.setMinutos((m) => ({ ...m, [s]: v }))} />
        ))}
      </section>
      <section aria-labelledby={`${idSetor}-motivos`} className="flex flex-col gap-3">
        <h3 id={`${idSetor}-motivos`} className="text-14 font-bold tracking-[.08em] text-texto-apoio">
          MOTIVOS
        </h3>
        <div role="group" aria-label="Setor dos motivos" className="flex gap-1 rounded-12 border border-borda bg-cartao p-1">
          {SETORES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={r.setor === s}
              title={NOME_SETOR[s]}
              onClick={() => {
                r.setSetor(s);
                r.setCampo(null);
              }}
              className={clsx(
                "h-toque min-w-0 flex-1 truncate rounded-9 px-2 text-15 font-bold",
                r.setor === s ? "bg-acao text-texto-branco" : "text-texto-2 hover:bg-cartao-selecionado",
                EFEITO_TOQUE,
              )}
            >
              {NOME_CURTO[s]}
            </button>
          ))}
        </div>
        <p className="text-15 text-texto-apoio">
          Lista inicial para conferir com a fábrica. O tablet mostra exatamente estes nomes, na mesma ordem; motivos já usados
          em registros antigos continuam no histórico.
        </p>
        {props.dados.config.categorias.map((c) => (
          <Categoria key={c.id} c={c} r={r} />
        ))}
      </section>
      {r.erro && (
        <p role="alert" className="rounded-12 border border-perda-borda bg-perda-fundo px-3.5 py-2.5 text-15 font-semibold text-perda-claro">
          {r.erro}
        </p>
      )}
    </Sobreposicao>
  );
}

export function PainelMotivos({ aberto, ...resto }: PainelMotivosProps) {
  // Fechado desmonta: abrir de novo recomeça do banco (o rascunho não salvo some).
  return aberto ? <Conteudo {...resto} /> : null;
}
