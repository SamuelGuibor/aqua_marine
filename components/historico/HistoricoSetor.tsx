"use client";

import clsx from "clsx";
import { useRouter } from "next/navigation";
import { type CSSProperties, useEffect, useMemo, useState } from "react";

import { Botao } from "@/components/base/Botao";
import { CampoBusca } from "@/components/base/CampoBusca";
import { Esqueleto, EstadoErro, EstadoVazio } from "@/components/base/Estados";
import { Icone } from "@/components/base/Icone";
import { Segmentado } from "@/components/base/Segmentado";
import { CabecalhoTela } from "@/components/casca/CabecalhoTela";
import { type CamposDaBusca, casaBusca, contadorDaBusca, termosDaBusca, textoSemAchado } from "@/components/vistas/historico";
import { type Periodo, PERIODO_PADRAO, textoDaMedida } from "@/lib/dominio/historico";
import type { SetorId } from "@/lib/dominio/tablets";
import { cores } from "@/lib/tema/tokens";

import { type DiaDaLista, ListaDias, trocarNaUrl } from "./ListaDias";
import { type CartaoDoResumo, CartaoResumo } from "./pecas";

// Casca compartilhada dos históricos (SCRUM-63; Montagem e Teste em SCRUM-64/65; o Desempenho do RH, SCRUM-69, usa
// as mesmas peças). Somente leitura. "Miolo que rola": do tablet para cima cabeçalho, filtros e resumo ficam parados e
// só a lista de dias rola; no celular a página inteira rola.
// - Período e medida são links (`Segmentado`, `?periodo=&medida=`): a página lê de novo no servidor.
// - Dia aberto (`?dia=`) e busca (`?busca=`, só Teste em 30 dias e Este mês) mudam no aparelho, sem ir ao servidor.
// - `Exportar CSV` baixa o arquivo da rota e mostra `Arquivo gerado: …` até trocar período ou medida.
// - Ao voltar para a aba, a página lê de novo (sem polling).

/** Cores do setor: quadradinho e barra (`--setor`), textos (`--setor-claro`) e foco (`--setor-foco`). */
const COR: Record<SetorId, { setor: string; claro: string; foco: string }> = {
  inj: { setor: cores.setor.inj.DEFAULT, claro: cores.setor.inj.claro, foco: cores.acao["claro-2"] },
  mon: { setor: cores.setor.mon.DEFAULT, claro: cores.setor.mon.claro, foco: cores.setor.mon["claro-2"] },
  tes: { setor: cores.setor.tes.DEFAULT, claro: cores.setor.tes.claro, foco: cores.setor.tes.claro },
};

export function estiloDoHistorico(setor: SetorId): CSSProperties {
  const c = COR[setor];
  return { "--setor": c.setor, "--setor-claro": c.claro, "--setor-foco": c.foco } as CSSProperties;
}

const OPCOES_PERIODO = [
  { valor: "hoje", texto: "Hoje" },
  { valor: "7d", texto: "7 dias", titulo: "Últimos 7 dias" },
  { valor: "30d", texto: "30 dias", titulo: "Últimos 30 dias" },
  { valor: "mes", texto: "Este mês" },
] as const;

export type DiaDoHistoricoNaLista = DiaDaLista & { busca?: CamposDaBusca };

export type HistoricoSetorProps = {
  setor: SetorId;
  /** Caminho da tela, ex.: `/fabrica/injetora/historico`. */
  caminho: string;
  hrefVoltar: string;
  rotuloVoltar: string;
  /** `Últimos 7 dias`, `Novembro`. */
  titulo: string;
  periodo: Periodo;
  /** Metros, ou `null` = todas. */
  medida: number | null;
  /** Medidas do filtro (as ativas do cadastro). */
  medidas: readonly number[];
  /** Nome do arquivo do recorte (`historico-injetora_7d_todas.csv`). */
  arquivo: string;
  /** Rota do CSV com o recorte. */
  hrefCsv: string;
  estado: "pronto" | "carregando" | "erro";
  resumo: readonly CartaoDoResumo[];
  dias: readonly DiaDoHistoricoNaLista[];
  /** Texto da lista vazia. */
  textoVazio: string;
  /** `?dia=` da página. */
  diaInicial?: string | null;
  /** Busca de dia (Teste & Embalagem): `ativa` só em 30 dias e Este mês; `inicial` = `?busca=`. */
  busca?: { ativa: boolean; inicial: string };
  /** Só para a galeria: a mensagem de arquivo gerado já aberta. */
  arquivoGerado?: string;
};

type Mensagem = { texto: string; ok: boolean; chave: string };

/**
 * Trocar de período vai por `<Link>`, que mantém o componente montado (a chave do segmento não inclui `?periodo=`):
 * a chave com o período remonta o miolo e zera o que fica só no aparelho — a busca digitada (SCRUM-65 CA4), a
 * mensagem do arquivo e o dia aberto. Trocar a medida mantém (a busca segue no link).
 */
export function HistoricoSetor(props: HistoricoSetorProps) {
  return <MioloDoHistorico key={props.periodo} {...props} />;
}

function MioloDoHistorico({
  setor,
  caminho,
  hrefVoltar,
  rotuloVoltar,
  titulo,
  periodo,
  medida,
  medidas,
  arquivo,
  hrefCsv,
  estado,
  resumo,
  dias,
  textoVazio,
  diaInicial = null,
  busca,
  arquivoGerado,
}: HistoricoSetorProps) {
  const router = useRouter();
  const chave = `${periodo}|${textoDaMedida(medida)}`;
  const [mensagem, setMensagem] = useState<Mensagem | null>(
    arquivoGerado ? { texto: `Arquivo gerado: ${arquivoGerado}`, ok: true, chave } : null,
  );
  const [exportando, setExportando] = useState(false);
  const [termo, setTermo] = useState(busca?.inicial ?? "");

  // Ao voltar para a aba, lê de novo (o dia de hoje muda; sem polling).
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, [router]);

  const buscando = Boolean(busca?.ativa);
  const termos = useMemo(() => (buscando ? termosDaBusca(termo) : []), [buscando, termo]);
  const visiveis = useMemo(
    () => (termos.length ? dias.filter((d) => !d.busca || casaBusca(termos, d.busca)) : dias),
    [dias, termos],
  );

  const pronto = estado === "pronto";
  const podeExportar = pronto && dias.length > 0;
  const mostrarMensagem = mensagem && mensagem.chave === chave ? mensagem : null;
  const textoMedida = textoDaMedida(medida);

  async function exportar() {
    if (!podeExportar || exportando) return;
    setExportando(true);
    try {
      const resposta = await fetch(hrefCsv, { credentials: "same-origin", cache: "no-store" });
      if (resposta.status === 200) {
        const url = URL.createObjectURL(await resposta.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = arquivo;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1_000);
        setMensagem({ texto: `Arquivo gerado: ${arquivo}`, ok: true, chave });
      } else if (resposta.status === 204) {
        setMensagem({ texto: "Nenhum dia para exportar no período.", ok: false, chave });
      } else {
        setMensagem({ texto: "Não foi possível gerar o arquivo. Tente de novo.", ok: false, chave });
      }
    } catch {
      setMensagem({ texto: "Sem conexão: não foi possível gerar o arquivo.", ok: false, chave });
    } finally {
      setExportando(false);
    }
  }

  const mudarBusca = (texto: string) => {
    setTermo(texto);
    trocarNaUrl({ busca: texto.trim() ? texto : null });
  };

  // Trocar período limpa a busca; trocar medida mantém (como no protótipo). O dia aberto volta ao mais recente.
  const paraPeriodo = { medida: medida === null ? undefined : textoMedida };
  const paraMedida = { periodo: periodo === PERIODO_PADRAO ? undefined : periodo, busca: buscando && termo.trim() ? termo : undefined };

  return (
    <div data-historico={setor} className="casca-rola bg-fundo text-texto [&_:focus-visible]:outline-[color:var(--setor-foco)]" style={estiloDoHistorico(setor)}>
      <CabecalhoTela
        hrefVoltar={hrefVoltar}
        rotuloVoltar={rotuloVoltar}
        sobretitulo={{ setor, texto: "Histórico" }}
        titulo={titulo}
        voltar52
        classeTitulo="text-24 tablet:text-28"
        acoes={
          <>
            {mostrarMensagem && (
              <span
                aria-live="polite"
                className={clsx(
                  "order-2 min-w-0 basis-full text-15 font-semibold tablet:order-none tablet:max-w-[340px] tablet:basis-auto tablet:truncate",
                  mostrarMensagem.ok ? "text-boa-claro" : "text-atencao-claro",
                )}
              >
                {mostrarMensagem.texto}
              </span>
            )}
            <Botao
              variante="secundario"
              altura={52}
              texto={17}
              icone="baixar"
              carregando={exportando}
              disabled={!podeExportar}
              onClick={exportar}
              className="flex-1 tablet:flex-none"
            >
              Exportar CSV
            </Botao>
          </>
        }
      />

      <section
        aria-label="Filtros"
        className="flex flex-col gap-2.5 border-b border-borda-nav px-3 py-2.5 tablet:flex-row tablet:flex-wrap tablet:items-center tablet:gap-x-6 tablet:px-6 tablet:py-3"
      >
        <div className="flex min-w-0 flex-col gap-1.5 tablet:flex-row tablet:items-center tablet:gap-2.5">
          <span aria-hidden="true" className="text-14 font-bold tracking-[.08em] text-texto-apoio">PERÍODO</span>
          <Segmentado
            rotulo="Período"
            opcoes={OPCOES_PERIODO}
            valor={periodo}
            parametro="periodo"
            valorPadrao={PERIODO_PADRAO}
            caminho={caminho}
            parametrosAtuais={paraPeriodo}
            altura={48}
            texto={16}
            espaco="compacto"
            larguraTotal
            className="tablet:inline-flex tablet:w-auto"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 tablet:flex-row tablet:items-center tablet:gap-2.5">
          <span aria-hidden="true" className="text-14 font-bold tracking-[.08em] text-texto-apoio">MEDIDA</span>
          <Segmentado
            rotulo="Medida"
            opcoes={[{ valor: "todas", texto: "Todas" }, ...medidas.map((m) => ({ valor: `${m}m`, texto: `${m} m` }))]}
            valor={textoMedida}
            parametro="medida"
            valorPadrao="todas"
            caminho={caminho}
            parametrosAtuais={paraMedida}
            altura={48}
            texto={16}
            espaco="compacto"
            larguraTotal
            className="tablet:inline-flex tablet:w-auto"
          />
        </div>
        {buscando && (
          <div className="flex min-w-0 flex-col gap-1.5 tablet:flex-row tablet:items-center tablet:gap-2.5">
            <span aria-hidden="true" className="text-14 font-bold tracking-[.08em] text-texto-apoio">BUSCAR DIA</span>
            <CampoBusca
              rotulo="Buscar dia"
              name="buscar-dia"
              autoComplete="off"
              spellCheck={false}
              placeholder="Ex.: 21 ou sexta…"
              value={termo}
              onChange={(e) => mudarBusca(e.target.value)}
              altura={56}
              texto={17}
              className="w-full tablet:w-[260px]"
              classeCaixa="!h-[58px] [&_input::-webkit-search-cancel-button]:hidden"
              fim={
                termo ? (
                  <button
                    type="button"
                    aria-label="Limpar a busca"
                    data-alvo="limpar-busca"
                    onClick={() => mudarBusca("")}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-9 bg-azulejo-botao text-texto-2"
                  >
                    <Icone nome="x" tamanho={20} />
                  </button>
                ) : undefined
              }
            />
            <span aria-live="polite" className="whitespace-nowrap text-15 text-texto-2">
              {contadorDaBusca(visiveis.length, dias.length, termos)}
            </span>
          </div>
        )}
      </section>

      {estado !== "erro" && (
        <section
          aria-label="Resumo do período"
          className="grid grid-cols-2 gap-2.5 px-3 pt-3 tablet:grid-cols-4 tablet:px-6 tablet:pt-3.5 pc:grid-cols-7"
        >
          {pronto
            ? resumo.map((c) => <CartaoResumo key={c.rotulo} {...c} />)
            : Array.from({ length: 7 }, (_, i) => <Esqueleto key={i} forma="bloco" className="!h-[92px]" rotulo="Carregando o resumo" />)}
        </section>
      )}

      <main
        aria-label="Dias do período"
        aria-busy={estado === "carregando"}
        className="casca-rola-miolo flex flex-col gap-2.5 px-3 py-3 tablet:px-6 tablet:pb-5 tablet:pt-3.5"
      >
        {estado === "carregando" && <Esqueleto forma="cartao" quantas={3} rotulo="Carregando os dias" />}
        {estado === "erro" && (
          <EstadoErro
            titulo="Não foi possível carregar o histórico"
            texto="Confira a conexão e tente de novo. Nada foi alterado."
            hrefTentar={caminho}
          />
        )}
        {pronto && dias.length === 0 && <EstadoVazio texto={textoVazio} />}
        {pronto && dias.length > 0 && visiveis.length === 0 && <EstadoVazio texto={textoSemAchado(termo)} />}
        {pronto && visiveis.length > 0 && <ListaDias key={chave} dias={visiveis} diaInicial={diaInicial} />}
      </main>
    </div>
  );
}
