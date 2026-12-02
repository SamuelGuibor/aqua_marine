// O rodapé de cada página do PDF (SCRUM-83): "Gerado em dd/mm/aaaa às hh:mm · página N de M". O número e o total são do
// próprio Chromium (as classes `pageNumber` e `totalPages` do `footerTemplate`), por isso saem certos em TODAS as páginas.

export const TAMANHO_MAXIMO_DO_RODAPE = 200;

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escaparHtml = (texto) => String(texto).replace(/[&<>"']/g, (c) => ESCAPES[c]);

/**
 * O `footerTemplate` do `page.pdf`. O Chromium renderiza o rodapé fora da página, com fonte 0 por padrão: o tamanho e a
 * cor vão inline. O recuo lateral acompanha a margem da folha (12 mm).
 */
export function rodapeHtml(texto) {
  return (
    '<div style="width:100%;box-sizing:border-box;padding:0 12mm;font-family:Arial,Helvetica,sans-serif;font-size:8px;color:#737373;' +
    'text-align:left;">' +
    `${escaparHtml(texto)} · página <span class="pageNumber"></span> de <span class="totalPages"></span>` +
    "</div>"
  );
}

/** Cabeçalho vazio (sem isso o Chromium imprime título e data no topo). */
export const CABECALHO_VAZIO = "<div></div>";
