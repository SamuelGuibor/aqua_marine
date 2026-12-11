import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Relatorio } from "@/lib/dominio/exportar";

import { FolhaRelatorio } from "./FolhaRelatorio";

const linhas = Array.from({ length: 100 }, (_, i) => [`Dia ${i + 1}`, 1000 + i]);
const relatorio: Relatorio = {
  tipo: "mensal",
  titulo: "Relatório mensal",
  periodo: ["Novembro 2026", "até 30/11 · 30 dias"],
  medida: null,
  setores: ["inj", "mon", "tes"],
  semDados: false,
  blocos: [
    { id: "resumo", titulo: "Resumo", colunas: ["Item", "Valor"], linhas: [["Placas", 4640], ["Área (m²)", 7313]] },
    { id: "dias", titulo: "Por dia", colunas: ["Dia", "Placas"], linhas },
  ],
};
const base = { tipo: "mensal" as const, medida: null, setores: relatorio.setores, relatorio, periodo: relatorio.periodo };
const linhasDe = (html: string) => (html.match(/<tr/g) ?? []).length;

describe("FolhaRelatorio", () => {
  it("impressão: todas as linhas, sem rodapé próprio e sem o cartão da prévia", () => {
    const html = renderToStaticMarkup(<FolhaRelatorio modo="impressao" {...base} geradoEm={new Date("2026-12-02T12:49:00Z")} />);
    // 2 linhas de cabeçalho de tabela + 2 do resumo + 100 do dia a dia
    expect(linhasDe(html)).toBe(2 + 2 + 100);
    expect(html).not.toContain("linhas no arquivo");
    expect(html).not.toContain("<footer");
    expect(html).not.toContain("página 1 de 1");
    expect(html).not.toContain('role="img"');
    expect(html).toContain('data-folha="impressao"');
    // linha de tabela não parte ao meio e o cabeçalho repete a cada página
    expect(html).toContain("break-inside-avoid");
    expect(html).toContain("table-header-group");
    // os números da prévia estão lá, com o formato do app
    expect(html).toContain("4.640");
    expect(html).toContain("7.313");
    expect(html).toContain("Novembro 2026");
  });

  it("prévia: corta em 60 linhas, avisa quantas ficaram no arquivo e leva o rodapé fixo", () => {
    const html = renderToStaticMarkup(<FolhaRelatorio modo="previa" {...base} geradoEm={new Date("2026-11-10T12:49:00Z")} />);
    expect(linhasDe(html)).toBe(2 + 2 + 60);
    expect(html).toContain("+ 40 linhas no arquivo.");
    expect(html).toContain("Gerado em 10/11/2026 às 09:49 · página 1 de 1");
    expect(html).toContain('role="img"');
  });

  it("sem dados: mostra a mensagem no lugar das tabelas", () => {
    const html = renderToStaticMarkup(<FolhaRelatorio modo="impressao" {...base} relatorio={null} vazio="Sem dados de novembro 2026" />);
    expect(html).toContain("Sem dados de novembro 2026");
    expect(linhasDe(html)).toBe(0);
  });
});
