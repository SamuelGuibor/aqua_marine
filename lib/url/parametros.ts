// Estado de tela na URL (SCRUM-27; síntese de front §0): filtro, detalhe aberto e painel aberto.
// Funções puras sobre URLSearchParams: servem para o servidor (searchParams da página) e para o cliente.

/** Busca no formato que o Next entrega à página (`await searchParams`). */
export type BuscaDaPagina = Record<string, string | string[] | undefined>;

/** Primeiro valor de um parâmetro, ou `null`. Aceita URLSearchParams ou o objeto da página. */
export function lerParametro(busca: URLSearchParams | BuscaDaPagina, chave: string): string | null {
  if (busca instanceof URLSearchParams) return busca.get(chave);
  const v = busca[chave];
  if (Array.isArray(v)) return v[0] ?? null;
  return v ?? null;
}

/** Valores de um filtro de escolha múltipla, gravado como `?setor=inj,mon`. Vazios são ignorados. */
export function lerLista(busca: URLSearchParams | BuscaDaPagina, chave: string): string[] {
  const v = lerParametro(busca, chave);
  if (!v) return [];
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Lista de volta para o texto do parâmetro (`null` quando vazia, para o parâmetro sair da URL). */
export function textoDaLista(valores: readonly string[]): string | null {
  const limpos = [...new Set(valores.filter(Boolean))];
  return limpos.length ? limpos.join(",") : null;
}

/**
 * Nova busca a partir da atual: `null` tira o parâmetro, texto troca. Os outros ficam.
 * Devolve `?a=1&b=2`, ou `""` quando não sobra nada.
 */
export function comParametros(
  atual: URLSearchParams | string,
  mudancas: Readonly<Record<string, string | null>>,
): string {
  const busca = new URLSearchParams(atual);
  for (const [chave, valor] of Object.entries(mudancas)) {
    if (valor === null || valor === "") busca.delete(chave);
    else busca.set(chave, valor);
  }
  const texto = busca.toString();
  return texto ? `?${texto}` : "";
}

/** Quantos dos filtros listados estão ativos (cada valor de uma lista conta um). */
export function contarFiltros(busca: URLSearchParams | BuscaDaPagina, chaves: readonly string[]): number {
  return chaves.reduce((soma, chave) => soma + lerLista(busca, chave).length, 0);
}
