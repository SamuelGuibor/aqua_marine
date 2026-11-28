// Escala dos gráficos (SCRUM-28): valor → posição em % e teto do eixo arredondado.
// Pura: sem React, sem `next/*`. Usada pelos componentes de components/graficos e pelos testes.

/** Número válido para conta: `null`, `NaN` e infinito viram 0. */
function finito(valor: number | null | undefined): number {
  return valor === null || valor === undefined || !Number.isFinite(valor) ? 0 : valor;
}

/**
 * Teto "redondo" do eixo: o menor múltiplo de um passo redondo que é ≥ `maximo × (1 + folga)`.
 * O passo é a potência de 10 do valor (801 → 100), ou metade dela quando o valor começa com 1
 * (120 → passo 50 → 150), para a barra mais alta não ficar baixa demais.
 * Exemplos: 801 → 900, 36 → 40, 384 → 400, 10 → 10, 4,1 → 5, 0 → 1.
 * Com `passo` fixo, só arredonda para cima nele (384 com passo 100 → 400).
 */
export function tetoDoEixo(maximo: number, opcoes: { folga?: number; passo?: number } = {}): number {
  const { folga = 0, passo } = opcoes;
  const alvo = Math.max(0, finito(maximo)) * (1 + Math.max(0, folga));
  if (alvo <= 0) return passo && passo > 0 ? passo : 1;
  if (passo && passo > 0) return arredondar(Math.ceil(alvo / passo - 1e-9) * passo);
  let p = 10 ** Math.floor(Math.log10(alvo));
  if (alvo / p < 2) p /= 2;
  return arredondar(Math.ceil(alvo / p - 1e-9) * p);
}

/** Tira o ruído de ponto flutuante (0,1 + 0,2) sem mudar o valor. */
function arredondar(valor: number): number {
  return Number(valor.toPrecision(12));
}

/**
 * Posição do valor no eixo, em % de 0 a 100 (0 = base, 100 = teto).
 * Trava nos dois lados: acima do teto vira 100, negativo vira 0. Teto inválido ou ≤ 0 → 0.
 */
export function posicao(valor: number | null | undefined, teto: number): number {
  const t = finito(teto);
  if (t <= 0) return 0;
  return Math.min(100, Math.max(0, (finito(valor) / t) * 100));
}

/**
 * Posição do valor entre `minimo` e `maximo`, em % (0 = mínimo, 100 = máximo), travada.
 * Para eixo que não começa em zero. Faixa vazia (máximo ≤ mínimo) → 0.
 */
export function posicaoEntre(valor: number | null | undefined, minimo: number, maximo: number): number {
  const faixa = finito(maximo) - finito(minimo);
  if (faixa <= 0) return 0;
  return Math.min(100, Math.max(0, ((finito(valor) - finito(minimo)) / faixa) * 100));
}

/**
 * Marcas do eixo de 0 ao teto, em `divisoes` partes iguais: `marcas(500, 5)` → [0, 100, 200, 300, 400, 500].
 */
export function marcas(teto: number, divisoes = 5): number[] {
  const n = Math.max(1, Math.round(divisoes));
  const t = Math.max(0, finito(teto));
  return Array.from({ length: n + 1 }, (_, i) => arredondar((t / n) * i));
}

/** Maior valor da lista (ignora inválidos); lista vazia → 0. */
export function maiorValor(valores: ReadonlyArray<number | null | undefined>): number {
  return valores.reduce<number>((maior, v) => Math.max(maior, finito(v)), 0);
}

/**
 * Centro da coluna `indice` de `total` colunas iguais, em % da largura: 5 colunas → 10, 30, 50, 70, 90.
 * Alinha os pontos da LinhaTendencia com as barras da BarrasPorDia logo acima.
 */
export function centroDaColuna(indice: number, total: number): number {
  if (total <= 0) return 0;
  return ((indice + 0.5) / total) * 100;
}
