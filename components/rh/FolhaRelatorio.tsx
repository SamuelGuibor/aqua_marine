import clsx from "clsx";

import {
  type Bloco,
  NOME_DO_SETOR,
  NOME_DO_TIPO,
  type Relatorio,
  type TipoExportar,
} from "@/lib/dominio/exportar";
import type { SetorId } from "@/lib/dominio/tablets";
import { dataHoraDoRodape } from "@/lib/exportar/rodape";
import { formatarNumero } from "@/lib/formatar";

// A folha do relatório (SCRUM-82 e SCRUM-83): a MESMA que a prévia do painel Exportar mostra e que a página de impressão
// entrega ao Chromium do serviço de PDF, para o arquivo sair igual ao que o RH viu. Sem estado e sem `use client`:
// serve a Server e a Client Component.
//  · `previa`: cartão branco de até 680 px, no painel; corta cada tabela em 60 linhas ("+N linhas no arquivo") e leva o
//    rodapé fixo "página 1 de 1".
//  · `impressao`: a página inteira em A4; todas as linhas, sem corte; linha de tabela nunca parte ao meio, o cabeçalho da
//    tabela repete em cada página e o rodapé "Gerado em … · página N de M" é do Chromium (um rodapé aqui duplicaria).
//    O cabeçalho da folha não depende da largura da tela (na impressão não há "tablet"): fica sempre em linha.
//
// Cores do papel: o Tailwind deste projeto tem a paleta fechada no protótipo (sem `white`, `black` nem `neutral-*`), então
// a folha, que é papel branco e não parte do tema escuro, define as suas com valores explícitos, todas aqui.
const PAPEL = {
  fundo: "bg-[#ffffff]",
  texto: "text-[#171717]",
  apoio: "text-[#525252]",
  fraco: "text-[#737373]",
  regua: "border-[#000000]",
  linhaForte: "border-[#d4d4d4]",
  linha: "border-[#e5e5e5]",
  tracejado: "border-[#a3a3a3]",
  etiqueta: "bg-[#f0f0f0]",
} as const;

export type ModoDaFolha = "previa" | "impressao";

const LINHAS_DA_PREVIA = 60;

function Tabela({ bloco, modo }: { bloco: Bloco; modo: ModoDaFolha }) {
  const impressao = modo === "impressao";
  const linhas = impressao ? bloco.linhas : bloco.linhas.slice(0, LINHAS_DA_PREVIA);
  const tabela = (
    <table className="w-full border-collapse text-14">
      <thead className={clsx(impressao && "table-header-group")}>
        <tr>
          {bloco.colunas.map((c, i) => (
            <th key={c} className={clsx("border-b px-2 py-1 font-semibold", PAPEL.linhaForte, PAPEL.apoio, i === 0 ? "text-left" : "text-right")}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {bloco.linhas.length === 0 && (
          <tr>
            <td colSpan={bloco.colunas.length} className={clsx("px-2 py-1.5", PAPEL.fraco)}>
              Nada neste período.
            </td>
          </tr>
        )}
        {linhas.map((l, i) => (
          <tr key={i} className={clsx(impressao && "break-inside-avoid")}>
            {l.map((v, j) => (
              <td key={j} className={clsx("border-b px-2 py-1", PAPEL.linha, j === 0 ? "text-left" : "text-right tabular-nums")}>
                {v === null ? "—" : typeof v === "number" ? formatarNumero(v, Number.isInteger(v) ? 0 : 2) : v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <section className="flex flex-col gap-1.5" data-bloco={bloco.id}>
      <h4 className={clsx("text-16 font-bold", impressao && "break-after-avoid")}>{bloco.titulo}</h4>
      {impressao ? (
        tabela
      ) : (
        <div className="overflow-x-auto">
          {tabela}
          {bloco.linhas.length > LINHAS_DA_PREVIA && (
            <p className={clsx("px-2 pt-1 text-12", PAPEL.fraco)}>+ {bloco.linhas.length - LINHAS_DA_PREVIA} linhas no arquivo.</p>
          )}
        </div>
      )}
    </section>
  );
}

export type PropsDaFolha = {
  modo: ModoDaFolha;
  tipo: TipoExportar;
  /** Comprimento da medida em metros; nulo = todas. */
  medida: number | null;
  setores: SetorId[];
  relatorio: Relatorio | null;
  /** Título e subtítulo do período, no canto do cabeçalho. */
  periodo: [string, string];
  /** Mensagem no lugar das tabelas (sem dados, datas ainda vazias); `null` mostra as tabelas. */
  vazio?: string | null;
  /** Instante do pedido; só a prévia usa (na impressão o rodapé é do Chromium). */
  geradoEm?: Date | null;
  carregando?: boolean;
};

export function FolhaRelatorio({ modo, tipo, medida, setores, relatorio, periodo, vazio = null, geradoEm = null, carregando = false }: PropsDaFolha) {
  const impressao = modo === "impressao";
  const [titulo, sub] = periodo;
  return (
    <div
      className={clsx(
        PAPEL.fundo,
        PAPEL.texto,
        impressao ? "w-full" : "mx-auto w-full max-w-[680px] rounded-6 px-4 py-[18px] tablet:px-9 tablet:py-8",
      )}
      {...(impressao ? { "data-folha": "impressao" } : { role: "img", "aria-label": "Prévia do relatório", "aria-busy": carregando })}
    >
      <header
        className={clsx(
          "flex gap-2 border-b-2 pb-3",
          PAPEL.regua,
          impressao ? "flex-row items-start justify-between" : "flex-col tablet:flex-row tablet:items-start tablet:justify-between",
        )}
      >
        <div className="flex flex-col">
          <span className={clsx("text-14 font-bold tracking-widest", PAPEL.apoio)}>AQUAPULSE</span>
          <h3 className={clsx("font-cond font-extrabold", impressao ? "text-28" : "text-22 tablet:text-28")}>{NOME_DO_TIPO[tipo]}</h3>
        </div>
        <div className={clsx("flex flex-col", impressao ? "items-end" : "tablet:items-end")}>
          <b className="text-16">{titulo}</b>
          <span className={clsx("text-14", PAPEL.apoio)}>{sub}</span>
        </div>
      </header>
      <p className="flex flex-wrap gap-2 py-3 text-14">
        <span className={clsx("rounded-full px-3 py-0.5", PAPEL.etiqueta)}>{medida === null ? "Todas as medidas" : `${medida} m`}</span>
        <span className={clsx("rounded-full px-3 py-0.5", PAPEL.etiqueta)}>
          {setores.length === 3 ? "Todos os setores" : setores.length === 0 ? "Nenhum setor" : setores.map((s) => NOME_DO_SETOR[s]).join(" · ")}
        </span>
      </p>
      {vazio ? (
        <div className={clsx("rounded-10 border border-dashed px-4 py-8 text-center text-16", PAPEL.tracejado, PAPEL.apoio)}>{vazio}</div>
      ) : (
        <div className="flex flex-col gap-4">{relatorio?.blocos.map((b) => <Tabela key={b.id} bloco={b} modo={modo} />)}</div>
      )}
      {!impressao && (
        <footer className={clsx("mt-4 border-t pt-2 text-12", PAPEL.linha, PAPEL.fraco)}>
          {geradoEm ? `Gerado em ${dataHoraDoRodape(geradoEm)} · página 1 de 1` : ""}
        </footer>
      )}
    </div>
  );
}
