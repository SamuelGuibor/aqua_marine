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
            <th key={c} className={clsx("border-b border-neutral-300 px-2 py-1 font-semibold text-neutral-600", i === 0 ? "text-left" : "text-right")}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {bloco.linhas.length === 0 && (
          <tr>
            <td colSpan={bloco.colunas.length} className="px-2 py-1.5 text-neutral-500">
              Nada neste período.
            </td>
          </tr>
        )}
        {linhas.map((l, i) => (
          <tr key={i} className={clsx(impressao && "break-inside-avoid")}>
            {l.map((v, j) => (
              <td key={j} className={clsx("border-b border-neutral-100 px-2 py-1", j === 0 ? "text-left" : "text-right tabular-nums")}>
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
            <p className="px-2 pt-1 text-12 text-neutral-500">+ {bloco.linhas.length - LINHAS_DA_PREVIA} linhas no arquivo.</p>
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
        "text-neutral-900",
        impressao
          ? "w-full bg-white"
          : "mx-auto w-full max-w-[680px] rounded-6 bg-white px-4 py-[18px] tablet:px-9 tablet:py-8",
      )}
      {...(impressao ? { "data-folha": "impressao" } : { role: "img", "aria-label": "Prévia do relatório", "aria-busy": carregando })}
    >
      <header className="flex flex-col gap-2 border-b-2 border-black pb-3 tablet:flex-row tablet:items-start tablet:justify-between">
        <div className="flex flex-col">
          <span className="text-14 font-bold tracking-widest text-neutral-600">AQUAPULSE</span>
          <h3 className="font-cond text-22 font-extrabold tablet:text-28">{NOME_DO_TIPO[tipo]}</h3>
        </div>
        <div className="flex flex-col tablet:items-end">
          <b className="text-16">{titulo}</b>
          <span className="text-14 text-neutral-600">{sub}</span>
        </div>
      </header>
      <p className="flex flex-wrap gap-2 py-3 text-14">
        <span className="rounded-full bg-neutral-100 px-3 py-0.5">{medida === null ? "Todas as medidas" : `${medida} m`}</span>
        <span className="rounded-full bg-neutral-100 px-3 py-0.5">
          {setores.length === 3 ? "Todos os setores" : setores.length === 0 ? "Nenhum setor" : setores.map((s) => NOME_DO_SETOR[s]).join(" · ")}
        </span>
      </p>
      {vazio ? (
        <div className="rounded-10 border border-dashed border-neutral-400 px-4 py-8 text-center text-16 text-neutral-600">{vazio}</div>
      ) : (
        <div className="flex flex-col gap-4">{relatorio?.blocos.map((b) => <Tabela key={b.id} bloco={b} modo={modo} />)}</div>
      )}
      {!impressao && (
        <footer className="mt-4 border-t border-neutral-200 pt-2 text-12 text-neutral-500">
          {geradoEm ? `Gerado em ${dataHoraDoRodape(geradoEm)} · página 1 de 1` : ""}
        </footer>
      )}
    </div>
  );
}
