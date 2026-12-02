"use client";

import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";

import { Botao, CaixaMarcar, Icone, Pilulas } from "@/components/base";
import { FolhaRelatorio } from "@/components/rh/FolhaRelatorio";
import { IconeRH } from "@/components/rh/IconeRH";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import { gravarParametros, useSobreposicaoNaUrl } from "@/hooks/useParametroUrl";
import { gerarExportacao } from "@/lib/acoes/exportar";
import {
  type EscolhaDePeriodo,
  type FormatoExportar,
  NOME_DA_SECAO,
  NOME_DO_SETOR,
  NOME_DO_TIPO,
  type Relatorio,
  type SecaoExportar,
  SECOES,
  TIPOS_EXPORTAR,
  type TipoExportar,
} from "@/lib/dominio/exportar";
import type { SetorId } from "@/lib/dominio/tablets";

// Painel Exportar (SCRUM-82; RH2-Painel-Exportar): abre por cima de qualquer tela do RH com `?painel=exportar`,
// já preenchido pela tela de origem. Formulário à esquerda e prévia à direita (PC e tablet deitado); em 1 coluna
// no tablet em pé; no celular, ou o formulário ou a prévia (`&previa=1`). Seções e formato ficam como o usuário
// deixou enquanto a página estiver aberta (memória do módulo); o resto recomeça a cada abertura.

const DICA: Record<TipoExportar, string> = {
  mensal: "Resumo da fábrica, setores, medidas, perdas, operadoras e metas",
  operadoras: "Montagem por pessoa, medida e dia",
  perdas: "Injetora (cabeçote, caninho, meio/total) e Teste, por medida",
  estoque: "Entradas, reservas por OP e expedições",
  fechamentos: "Quem fechou, corrigiu ou usou −1 em cada dia",
};

const MEDIDAS = [
  { valor: "todas", texto: "Todas" },
  { valor: "2", texto: "2 m" },
  { valor: "3", texto: "3 m" },
  { valor: "4", texto: "4 m" },
  { valor: "5", texto: "5 m" },
];
const SETORES: SetorId[] = ["inj", "mon", "tes"];
const ROTULO_FORMATO: Record<FormatoExportar, string> = { pdf: "PDF", xlsx: "Excel", csv: "CSV" };

/** O que fica entre uma abertura e outra, até recarregar a página. */
const memoria: { secoes: SecaoExportar[]; formato: FormatoExportar } = { secoes: [...SECOES], formato: "xlsx" };

type Estado = {
  tipo: TipoExportar;
  periodo: EscolhaDePeriodo["tipo"];
  de: string;
  ate: string;
  medida: number | null;
  setores: SetorId[];
};

/** Preenche tipo, período, medida e setores pela tela de origem (`pxDe` do protótipo). */
function estadoDaTela(): Estado {
  const base: Estado = { tipo: "mensal", periodo: "mes", de: "", ate: "", medida: null, setores: [...SETORES] };
  if (typeof window === "undefined") return base;
  const busca = new URLSearchParams(window.location.search);
  const medida = Number(String(busca.get("medida") ?? "").replace(/m$/i, "").replace(",", "."));
  if (medida > 0) base.medida = medida;
  if (window.location.pathname.startsWith("/rh/pedidos")) base.tipo = "estoque";
  if (window.location.pathname.startsWith("/rh/desempenho")) {
    if (busca.get("periodo") === "7d") base.periodo = "7d";
    const setor = busca.get("setor");
    if (setor === "inj" || setor === "mon" || setor === "tes") base.setores = [setor];
  }
  return base;
}

type Previa = { chave: string; relatorio: Relatorio | null; geradoEm: string | null; falhou: boolean };

function periodoDe(e: Estado): EscolhaDePeriodo {
  return e.periodo === "datas" ? { tipo: "datas", de: e.de, ate: e.ate } : { tipo: e.periodo };
}

function Folha({ previa, estado, carregando }: { previa: Previa | null; estado: Estado; carregando: boolean }) {
  const r = previa?.relatorio ?? null;
  const periodo: [string, string] = r?.periodo ?? (estado.periodo === "datas" ? ["Escolha as datas", ""] : ["Sem dados", ""]);
  const vazio =
    estado.periodo === "datas" && (!estado.de || !estado.ate)
      ? "Escolha as datas"
      : r && !r.semDados
        ? null
        : previa && !carregando
          ? `Sem dados de ${periodo[0].toLowerCase()}`
          : null;
  return (
    <FolhaRelatorio
      modo="previa"
      tipo={estado.tipo}
      medida={estado.medida}
      setores={estado.setores}
      relatorio={r}
      periodo={periodo}
      vazio={vazio}
      geradoEm={previa?.geradoEm ? new Date(previa.geradoEm) : null}
      carregando={carregando}
    />
  );
}

function Corpo({ aoFechar }: { aoFechar: () => void }) {
  const [estado, setEstado] = useState<Estado>(estadoDaTela);
  const [secoes, setSecoesLocal] = useState<SecaoExportar[]>(memoria.secoes);
  const [formato, setFormatoLocal] = useState<FormatoExportar>(memoria.formato);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [verPrevia, setVerPrevia] = useState(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("previa") === "1",
  );
  const [baixando, setBaixando] = useState(false);
  const [aviso, setAviso] = useState<{ tom: "ok" | "erro"; texto: string } | null>(null);

  const datasIncompletas = estado.periodo === "datas" && (!estado.de || !estado.ate);
  const datasInvertidas = estado.periodo === "datas" && Boolean(estado.de && estado.ate && estado.de > estado.ate);
  const pedido = useMemo(
    () => ({ tipo: estado.tipo, periodo: periodoDe(estado), medida: estado.medida, setores: estado.setores, secoes, formato }),
    [estado, secoes, formato],
  );
  const chave = JSON.stringify(pedido);
  const consulta = datasIncompletas || datasInvertidas ? null : chave;

  useEffect(() => {
    if (!consulta) return;
    const aborta = new AbortController();
    const espera = setTimeout(() => {
      fetch("/api/exportar/previa", { method: "POST", body: consulta, headers: { "Content-Type": "application/json" }, signal: aborta.signal, cache: "no-store" })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
        .then((j: { relatorio: Relatorio | null; geradoEm?: string }) => setPrevia({ chave: consulta, relatorio: j.relatorio, geradoEm: j.geradoEm ?? null, falhou: false }))
        .catch((e: unknown) => {
          if ((e as { name?: string }).name !== "AbortError") setPrevia({ chave: consulta, relatorio: null, geradoEm: null, falhou: true });
        });
    }, 200);
    return () => {
      clearTimeout(espera);
      aborta.abort();
    };
  }, [consulta]);

  const carregando = consulta !== null && previa?.chave !== consulta;
  const atual = previa?.chave === consulta ? previa : null;
  const semDados = !atual || !atual.relatorio || atual.relatorio.semDados;
  const podeBaixar = !baixando && estado.setores.length > 0 && !datasIncompletas && !datasInvertidas && !carregando && !semDados;

  function mudar(p: Partial<Estado>) {
    setEstado((e) => ({ ...e, ...p }));
    setAviso(null);
  }

  async function baixar() {
    setBaixando(true);
    setAviso(null);
    try {
      const r = await gerarExportacao(pedido);
      if (r.ok) {
        const a = document.createElement("a");
        a.href = r.url;
        a.download = r.nome;
        document.body.append(a);
        a.click();
        a.remove();
        setAviso({ tom: "ok", texto: `Arquivo gerado: ${r.nome}` });
      } else {
        const texto: Record<string, string> = {
          sem_dados: "Não há dados neste período.",
          sem_setor: "Marque ao menos um setor.",
          datas_invalidas: "A data \"De\" não pode ser depois de \"Até\".",
          pdf_falhou: "Não foi possível gerar o PDF. Tente de novo ou baixe em Excel.",
        };
        setAviso({ tom: "erro", texto: texto[r.erro] ?? "Não foi possível gerar o arquivo. Tente de novo." });
      }
    } catch {
      setAviso({
        tom: "erro",
        texto:
          formato === "pdf"
            ? "Não foi possível gerar o PDF. Tente de novo ou baixe em Excel."
            : "Não foi possível gerar o arquivo. Confira a conexão e tente de novo.",
      });
    } finally {
      setBaixando(false);
    }
  }

  const alternarPrevia = (v: boolean) => {
    setVerPrevia(v);
    gravarParametros({ previa: v ? "1" : null }, "replace");
  };
  const alternar = <T extends string>(lista: readonly T[], item: T) => (lista.includes(item) ? lista.filter((x) => x !== item) : [...lista, item]);

  const formulario = (
    <div className={clsx("flex min-w-0 flex-col gap-[18px] px-4 py-4 tablet:px-5 posto:w-[400px] posto:shrink-0 posto:overflow-y-auto", verPrevia && "hidden tablet:flex")}>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-14 font-semibold uppercase tracking-wide text-texto-apoio">Tipo</legend>
        <div className="grid grid-cols-2 gap-2">
          {TIPOS_EXPORTAR.map((t) => (
            <button
              key={t}
              type="button"
              title={DICA[t]}
              aria-pressed={estado.tipo === t}
              onClick={() => mudar({ tipo: t })}
              className={clsx("flex min-h-[76px] items-center gap-2 rounded-12 border px-3 text-left text-15 font-semibold", estado.tipo === t ? "border-2 border-acao bg-azulejo-botao" : "border-borda-controle")}
            >
              <Icone nome="baixar" tamanho={18} />
              {NOME_DO_TIPO[t]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <span className="text-14 font-semibold uppercase tracking-wide text-texto-apoio">Período</span>
        <Pilulas
          rotulo="Período"
          altura="toque"
          valor={estado.periodo}
          aoMudar={(v) => mudar({ periodo: v as Estado["periodo"] })}
          opcoes={[
            { valor: "mes", texto: "Mês atual" },
            { valor: "anterior", texto: "Mês anterior" },
            { valor: "7d", texto: "Últimos 7 dias" },
            { valor: "datas", texto: "Escolher datas" },
          ]}
        />
        {estado.periodo === "datas" && (
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-14 text-texto-apoio">
              De
              <input type="date" value={estado.de} onChange={(e) => mudar({ de: e.target.value })} aria-invalid={datasInvertidas || undefined} className="h-11 rounded-12 border border-borda-controle bg-fundo px-3 text-16 text-texto [color-scheme:dark]" />
            </label>
            <label className="flex flex-col gap-1 text-14 text-texto-apoio">
              Até
              <input type="date" value={estado.ate} onChange={(e) => mudar({ ate: e.target.value })} aria-invalid={datasInvertidas || undefined} className="h-11 rounded-12 border border-borda-controle bg-fundo px-3 text-16 text-texto [color-scheme:dark]" />
            </label>
            {datasInvertidas && (
              <span role="alert" className="col-span-2 text-14 font-semibold text-perda-claro">
                &quot;De&quot; não pode ser depois de &quot;Até&quot;.
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-14 font-semibold uppercase tracking-wide text-texto-apoio">Medida</span>
        <Pilulas rotulo="Medida" altura="toque" valor={estado.medida === null ? "todas" : String(estado.medida)} aoMudar={(v) => mudar({ medida: v === "todas" ? null : Number(v) })} opcoes={MEDIDAS} />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-14 font-semibold uppercase tracking-wide text-texto-apoio">Setores</span>
        <Pilulas multipla rotulo="Setores" altura="toque" valores={estado.setores} aoMudar={(v) => mudar({ setores: v as SetorId[] })} opcoes={SETORES.map((s) => ({ valor: s, texto: NOME_DO_SETOR[s], setor: s }))} />
      </div>

      {estado.tipo === "mensal" && (
        <fieldset className="flex flex-col">
          <legend className="mb-1 text-14 font-semibold uppercase tracking-wide text-texto-apoio">Seções</legend>
          {SECOES.map((s) => (
            <CaixaMarcar
              key={s}
              rotulo={s === "setor" ? "Por setor e meta" : s === "operadoras" ? "Operadoras" : NOME_DA_SECAO[s]}
              checked={secoes.includes(s)}
              onChange={() => {
                const novo = alternar(secoes, s);
                memoria.secoes = novo;
                setSecoesLocal(novo);
              }}
            />
          ))}
        </fieldset>
      )}

      <div className="flex flex-col gap-2">
        <span className="text-14 font-semibold uppercase tracking-wide text-texto-apoio">Formato</span>
        <Pilulas
          rotulo="Formato"
          altura="toque"
          valor={formato}
          aoMudar={(v) => {
            memoria.formato = v as FormatoExportar;
            setFormatoLocal(v as FormatoExportar);
            setAviso(null);
          }}
          opcoes={[
            { valor: "pdf", texto: "PDF" },
            { valor: "xlsx", texto: "Excel" },
            { valor: "csv", texto: "CSV" },
          ]}
        />
      </div>

      <CaixaMarcar rotulo="Enviar todo dia 1º por e-mail para o RH" disabled dica="Chega com o envio mensal por e-mail." />
    </div>
  );

  const folha = (
    <div className={clsx("min-w-0 flex-1 bg-[#182233] p-3 tablet:p-6 posto:overflow-y-auto", !verPrevia && "hidden tablet:block")}>
      <Folha previa={atual} estado={estado} carregando={carregando} />
      {atual?.falhou && (
        <p role="alert" className="mt-3 text-center text-14 font-semibold text-perda-claro">
          Não foi possível montar a prévia. Tente de novo.
        </p>
      )}
    </div>
  );

  return (
    <Sobreposicao
      aberta
      aoFechar={aoFechar}
      titulo={
        <>
          <IconeRH nome="exportar" tamanho={24} className="mr-2.5 hidden align-[-3px] text-texto-apoio tablet:inline-block" />
          {verPrevia ? <span className="tablet:hidden">Prévia</span> : null}
          <span className={clsx(verPrevia && "hidden tablet:inline")}>Exportar</span>
        </>
      }
      forma="painel"
      largura={1180}
      classeCorpo="flex flex-col p-0 tablet:flex-col posto:flex-row"
      rodape={
        <div className="flex w-full flex-col gap-2 tablet:flex-row tablet:items-center tablet:gap-2.5">
          {aviso && (
            <span
              role={aviso.tom === "erro" ? "alert" : "status"}
              className={clsx("min-w-0 text-14 font-semibold leading-snug tablet:mr-auto tablet:flex-1", aviso.tom === "ok" ? "text-acao-claro" : "text-perda-claro")}
            >
              {aviso.texto}
            </span>
          )}
          <div className="flex items-center justify-end gap-2.5 [&>*]:min-w-0 [&>*]:flex-1 tablet:[&>*]:flex-none">
            <Botao variante="secundario" altura={48} className="tablet:hidden" onClick={() => alternarPrevia(!verPrevia)}>
              {verPrevia ? "Formulário" : "Ver prévia"}
            </Botao>
            <Botao variante="secundario" altura={48} className="hidden tablet:inline-flex" onClick={aoFechar}>
              Fechar
            </Botao>
            <Botao variante="primario" altura={48} carregando={baixando} disabled={!podeBaixar} onClick={baixar} data-baixar-exportar="">
              {baixando ? "Gerando…" : `Baixar ${ROTULO_FORMATO[formato]}`}
            </Botao>
          </div>
        </div>
      }
    >
      {formulario}
      {folha}
    </Sobreposicao>
  );
}

/** O painel inteiro: aberto pela URL (`?painel=exportar`); cada abertura recomeça pela tela de origem. */
export function PainelExportar() {
  const { aberta, fechar } = useSobreposicaoNaUrl("painel", "exportar");
  return aberta ? <Corpo aoFechar={fechar} /> : null;
}
