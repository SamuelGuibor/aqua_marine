// Barra do setor (SCRUM-45): o que a conferência geral não mede. Altura e linhas por largura (CA6),
// botões de 48 px (CA4) e a pílula longa que corta sem mudar a altura (CA5).
import { expect, test } from "@playwright/test";

import { abrirTela, janelaDoTeste } from "./medidas";

const barra = "[data-barra-setor]";

async function caixa(page: import("@playwright/test").Page, seletor: string) {
  const c = await page.locator(seletor).first().boundingBox();
  if (!c) throw new Error(`Sem caixa: ${seletor}`);
  return c;
}

test("barra do setor · alturas e linhas por largura (CA4, CA6)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "casca-operador", "padrao");

  const voltar = await caixa(page, `${barra} a[aria-label="Voltar para Setores"]`);
  const pausar = await caixa(page, `${barra} button:has-text("Pausar")`);
  const historico = await caixa(page, `${barra} a:has-text("Histórico")`);
  for (const alvo of [voltar, pausar, historico]) expect(Math.round(alvo.height)).toBe(48);
  expect(await page.locator(`${barra} a:has-text("Histórico")`).getAttribute("href")).toBe(
    "/fabrica/injetora/historico",
  );
  expect(await page.locator(`${barra} a[aria-label="Voltar para Setores"]`).getAttribute("href")).toBe("/fabrica");

  const logo = page.locator(`${barra} img[alt="AquaPulse"]`);
  const sufixo = page.locator(`${barra} :text("· Produção de placas")`);
  const altura = (await caixa(page, barra)).height;

  if (janela.largura >= 1280) {
    expect(Math.round(altura)).toBe(68);
    await expect(logo).toBeVisible();
    await expect(sufixo).toBeVisible();
    // Uma linha: voltar, "Pausar" e "Histórico" na mesma faixa.
    expect(Math.abs(pausar.y - voltar.y)).toBeLessThan(2);
  } else {
    await expect(logo).toBeHidden();
    await expect(sufixo).toBeHidden();
  }

  if (janela.largura < 768) {
    // Duas linhas: "Pausar" e "Histórico" lado a lado embaixo, dividindo a largura.
    expect(pausar.y).toBeGreaterThan(voltar.y + voltar.height);
    expect(Math.abs(pausar.y - historico.y)).toBeLessThan(2);
    expect(Math.abs(pausar.width - historico.width)).toBeLessThan(2);
    expect(pausar.width + historico.width).toBeGreaterThan(janela.largura * 0.5);
  }
});

test("barra do setor · pílula de 60 caracteres corta com reticências sem mudar a altura (CA5)", async ({
  page,
}, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.largura < 1280 || janela.soAvisa, "a altura fixa de 68 px é do arranjo de 1280");
  await abrirTela(page, "casca-operador", "pilula-longa");
  expect(Math.round((await caixa(page, barra)).height)).toBe(68);
  const cortada = await page
    .locator(`${barra} [title^="Pausado"] .truncate`)
    .evaluate((el) => el.scrollWidth > el.clientWidth);
  // Em 1440 sobra espaço e o texto inteiro cabe; em 1280 ele corta.
  if (janela.largura === 1280) expect(cortada).toBe(true);
  await expect(page.locator(`${barra} :text("Só leitura")`)).toBeVisible();
});

test("barra do setor · a situação curta aparece inteira em toda largura, inclusive em só leitura", async ({
  page,
}, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  for (const estado of ["padrao", "so-leitura", "sem-producao", "fechado"]) {
    await abrirTela(page, "casca-operador", estado);
    const cortada = await page
      .locator(`${barra} [title] .truncate`)
      .first()
      .evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(cortada, `pílula cortada em ${estado}`).toBe(false);
  }
});

test("cabeçalho de tela · 80 a 88 px do tablet para cima, com e sem subtítulo", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa || janela.largura < 768, "no celular a altura é automática");
  for (const estado of ["padrao", "historico", "mesas", "subtitulo"]) {
    await abrirTela(page, "cabecalho-tela", estado);
    const altura = Math.round((await caixa(page, "header")).height);
    expect(altura, `altura em ${estado}`).toBeGreaterThanOrEqual(80);
    expect(altura, `altura em ${estado}`).toBeLessThanOrEqual(88);
  }
});
