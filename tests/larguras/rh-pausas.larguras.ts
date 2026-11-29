// RH · Pausas (SCRUM-77, 78, 79): o que a conferência geral não mede. Roda na galeria (`rh-pausas`), sem banco.
import { expect, type Page, test } from "@playwright/test";

import { abrirTela, janelaDoTeste } from "./medidas";

async function caixa(page: Page, seletor: string) {
  const c = await page.locator(seletor).first().boundingBox();
  if (!c) throw new Error(`Sem caixa: ${seletor}`);
  return c;
}

const numero = (page: Page, id: string) => page.locator(`[data-numero="${id}"]`);

async function escolherFiltro(page: Page, largura: number, grupo: "Período" | "Setor", opcao: string, longa = opcao) {
  if (largura >= 768) {
    await page.getByRole("group", { name: grupo.toUpperCase() }).getByRole("button", { name: opcao, exact: true }).click();
  } else {
    await page.getByRole("button", { name: "Filtros" }).click();
    const folha = page.getByRole("dialog", { name: "Filtros" });
    await folha.getByRole("group", { name: grupo }).getByRole("button", { name: longa, exact: true }).click();
    await folha.getByRole("button", { name: "Ver resultado" }).click();
  }
}

test("Pausas · números do protótipo em Hoje · Todos (77 CA1)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "padrao");
  await expect(numero(page, "parado").locator("[data-valor]")).toHaveText("1h26");
  await expect(numero(page, "paradas").locator("[data-valor]")).toHaveText("5");
  await expect(numero(page, "paradas").locator("[data-nota]")).toHaveText("+ 2 de refeição");
  await expect(numero(page, "avisos").locator("[data-valor]")).toHaveText("4");
  await expect(numero(page, "avisos").locator("[data-valor]")).toHaveCSS("color", "rgb(252, 211, 77)");
  await expect(numero(page, "avisos").locator("[data-nota]")).toHaveText("1 sem resposta · classificar");
  await expect(numero(page, "causa").locator("[data-valor]")).toHaveText("Manutenção");
  await expect(numero(page, "causa").locator("[data-nota]")).toHaveText("43 min · 50% do tempo parado");
  // Refeição só no rodapé (77 CA2).
  await expect(page.locator("[data-refeicao]")).toContainText("20 min");
  await expect(page.getByRole("group", { name: "Tempo parado por motivo" }).getByRole("button", { name: /^Refeição/ })).toHaveCount(0);
});

test("Pausas · tocar em Manutenção filtra o registro e não muda os números; trocar o período tira (77 CA3)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "padrao");
  const barras = page.getByRole("group", { name: "Tempo parado por motivo" });
  await barras.getByRole("button", { name: /^Manutenção/ }).click();
  await expect(barras.getByRole("button", { name: /^Manutenção/ })).toHaveAttribute("aria-pressed", "true");
  await expect(barras.getByRole("button", { name: /^Falta de material/ })).toHaveCSS("opacity", "0.35");
  await expect(page.getByRole("button", { name: "Tirar filtro Manutenção" })).toBeVisible();
  await expect(page.locator("[data-pausa]")).toHaveCount(2);
  await expect(numero(page, "parado").locator("[data-valor]")).toHaveText("1h26");
  await escolherFiltro(page, janela.largura, "Período", "Ontem", "Ontem · 09/11");
  await expect(page.getByRole("button", { name: "Tirar filtro Manutenção" })).toHaveCount(0);
  await expect(barras.getByRole("button", { name: /^Manutenção/ })).toHaveCount(0);
});

test("Pausas · Montagem recalcula e esmaece os outros setores sem sumir (77 CA4)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "padrao");
  await escolherFiltro(page, janela.largura, "Setor", "Montagem");
  await expect(numero(page, "parado").locator("[data-valor]")).toHaveText("18 min");
  await expect(page.locator("[data-pausa]")).toHaveCount(2);
  await expect(page.locator('[data-setor-agora="inj"]')).toHaveCSS("opacity", "0.4");
  await expect(page.locator('[data-setor-agora="mon"]')).toHaveCSS("opacity", "1");
  await expect(page.locator('[data-setor-agora="tes"]')).toBeVisible();
  const descricao = await page.getByRole("img", { name: /^Hoje, 07:00 a 09:49/ }).getAttribute("aria-label");
  expect(descricao).toContain("Injetora: 07:52");
});

test("Pausas · setor pausado em âmbar e a linha em andamento só com a hora (77 CA5)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "padrao");
  const tes = page.locator('[data-setor-agora="tes"]');
  await expect(tes).toHaveAttribute("data-tom", "pausado");
  await expect(tes).toContainText("Pausado · 4 min");
  await expect(tes).toContainText("Refeição › Café");
  await expect(tes).toContainText("desde 09:45");
  const linha = page.locator("[data-pausa]").first();
  await expect(linha).toContainText("09:45");
  await expect(linha).toContainText("em andamento");
  await expect(linha).not.toContainText("09:45–");
  await expect(page.locator('[data-setor-agora="inj"]')).toContainText("avisa depois de 10 min sem contar");
});

test("Pausas · sem pausa: caixa vazia e números zerados (77 CA7)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "vazio");
  await expect(page.getByText("Nenhuma pausa com este filtro")).toBeVisible();
  await expect(numero(page, "parado").locator("[data-valor]")).toHaveText("0 min");
  await expect(numero(page, "paradas").locator("[data-valor]")).toHaveText("0");
  await expect(numero(page, "avisos").locator("[data-nota]")).toHaveText("todos respondidos");
  await expect(numero(page, "causa").locator("[data-nota]")).toHaveText("nenhuma parada");
});

test("Pausas · arranjo por largura: 2 colunas no PC (e 1280×800), 1 coluna abaixo; registro em tabela só no PC (77 CA8)", async ({
  page,
}, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "padrao");
  const motivos = await caixa(page, 'section:has(> div > h2:text-is("Tempo parado por motivo"))');
  const linha = await caixa(page, 'section:has(> div > h2:text-is("Linha do tempo · hoje"))');
  if (janela.largura >= 1200) {
    expect(Math.abs(motivos.y - linha.y)).toBeLessThan(2);
    expect(linha.x).toBeGreaterThan(motivos.x + motivos.width);
    await expect(page.getByText("COMO FOI REGISTRADA")).toBeVisible();
  } else {
    expect(linha.y).toBeGreaterThan(motivos.y + motivos.height);
    await expect(page.getByText("COMO FOI REGISTRADA")).toBeHidden();
  }
  // Celular: os filtros viram "Filtros" + chip; "Motivos e regras" vai para o menu ⋯.
  if (janela.largura < 768) {
    await expect(page.locator("[data-abrir-motivos]")).toBeHidden();
    await page.getByRole("button", { name: "Metas e Exportar" }).click();
    await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(["Metas", "Exportar", "Motivos e regras"]);
  } else {
    await expect(page.locator("[data-abrir-motivos]")).toBeVisible();
  }
});

test("Pausas · celular: o chip do filtro ativo tira tudo (77 CA8)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.largura >= 768, "só no celular");
  await abrirTela(page, "rh-pausas", "ontem-montagem");
  const chip = page.getByRole("button", { name: /^Tirar os filtros/ });
  await expect(chip).toContainText("Ontem · Montagem");
  await chip.click();
  await expect(chip).toHaveCount(0);
  await expect(numero(page, "parado").locator("[data-valor]")).toHaveText("1h26");
});
