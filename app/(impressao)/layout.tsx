import type { Metadata } from "next";
import type { ReactNode } from "react";

// Páginas de impressão (SCRUM-83): o serviço de PDF abre `/relatorio/<tipo>?t=<token>` no Chromium e imprime. Sem barra,
// sem menu e sem o tema escuro do app: folha branca. Ficam sob o layout raiz (o único `<html>`), por isso o fundo e o
// esquema de cores são ajustados aqui. A margem e o tamanho da folha (A4 retrato) são do serviço de PDF.

export const metadata: Metadata = {
  title: "Relatório · AquaPulse",
  robots: { index: false, follow: false },
};

const ESTILO = `
  :root { color-scheme: light; }
  html, body { background: #fff !important; color: #171717 !important; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

export default function LayoutDeImpressao({ children }: { children: ReactNode }) {
  return (
    <>
      <style>{ESTILO}</style>
      {children}
    </>
  );
}
