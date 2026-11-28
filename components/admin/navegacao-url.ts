// Estado das telas do Admin na URL (?tablet=, ?novo=1, ?usuario=, ?acao=), sem ir ao servidor:
// o replaceState do navegador é integrado ao roteador do Next, e quem lê useSearchParams
// redesenha na hora. Só de Client Component (usa window).

/** Troca parâmetros da URL atual; `null` tira o parâmetro. Os outros ficam como estão. */
export function trocarParametros(mudancas: Record<string, string | null>) {
  const busca = new URLSearchParams(window.location.search);
  for (const [chave, valor] of Object.entries(mudancas)) {
    if (valor === null) busca.delete(chave);
    else busca.set(chave, valor);
  }
  const texto = busca.toString();
  window.history.replaceState(null, "", texto ? `?${texto}` : window.location.pathname);
}

/** Id do painel de detalhe das telas do Admin (um por página). */
export const ID_DO_PAINEL = "painel-admin";

/**
 * No tablet em pé e no celular o painel fica abaixo da lista: rola a página até ele.
 * Com 2 colunas (a partir de 1024) o painel já está à vista e nada rola.
 */
export function rolarAtePainel() {
  if (window.matchMedia("(min-width: 1024px)").matches) return;
  const painel = document.getElementById(ID_DO_PAINEL);
  if (!painel) return;
  const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  requestAnimationFrame(() => painel.scrollIntoView({ block: "start", behavior: suave ? "smooth" : "auto" }));
}

/** Copia texto; sem a API (página sem HTTPS), usa o jeito antigo. */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const campo = document.createElement("textarea");
    campo.value = texto;
    campo.setAttribute("readonly", "");
    campo.style.position = "fixed";
    campo.style.opacity = "0";
    document.body.appendChild(campo);
    campo.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    campo.remove();
    return ok;
  }
}
