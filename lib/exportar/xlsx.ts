// Excel (.xlsx) sem biblioteca de planilha: um zip com o XML mínimo que o Excel e o LibreOffice abrem. Uma aba por
// bloco do relatório; texto em `inlineStr` e número como número (o Excel em português mostra a vírgula sozinho).
import { strToU8, zipSync } from "fflate";

import type { Bloco } from "../dominio/exportar";

const escapar = (t: string) =>
  t.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c] ?? c).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

/** Nome de aba: até 31 letras, sem `[]:*?/\`, único na pasta. */
export function nomesDeAba(titulos: readonly string[]): string[] {
  const usados = new Set<string>();
  return titulos.map((t, i) => {
    const base = t.replace(new RegExp("[\\[\\]:*?/\\\\]", "g"), " ").trim().slice(0, 28) || `Aba ${i + 1}`;
    let nome = base;
    for (let n = 2; usados.has(nome.toLowerCase()); n++) nome = `${base.slice(0, 28)} ${n}`;
    usados.add(nome.toLowerCase());
    return nome;
  });
}

const coluna = (i: number) => String.fromCharCode(65 + (i % 26)).padStart(i >= 26 ? 2 : 1, String.fromCharCode(64 + Math.floor(i / 26)));

function planilha(b: Bloco): string {
  const linha = (valores: readonly (string | number | null)[], n: number) =>
    `<row r="${n}">${valores
      .map((v, i) => {
        if (v === null || v === undefined) return "";
        const ref = `${coluna(i)}${n}`;
        return typeof v === "number" && Number.isFinite(v)
          ? `<c r="${ref}"><v>${v}</v></c>`
          : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapar(String(v))}</t></is></c>`;
      })
      .join("")}</row>`;
  const linhas = [linha(b.colunas, 1), ...b.linhas.map((l, i) => linha(l, i + 2))];
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${linhas.join("")}</sheetData></worksheet>`;
}

/** O arquivo .xlsx com uma aba por bloco (sem bloco, uma aba vazia: o Excel não abre pasta sem aba). */
export function xlsxDosBlocos(blocos: readonly Bloco[]): Uint8Array {
  const lista: Bloco[] = blocos.length ? [...blocos] : [{ id: "vazio", titulo: "Relatório", colunas: [], linhas: [] }];
  const abas = nomesDeAba(lista.map((b) => b.titulo));
  const arquivos: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${lista
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join("")}</Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${abas
        .map((nome, i) => `<sheet name="${escapar(nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${lista
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join("")}</Relationships>`,
    ),
  };
  lista.forEach((b, i) => {
    arquivos[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(planilha(b));
  });
  return zipSync(arquivos);
}
