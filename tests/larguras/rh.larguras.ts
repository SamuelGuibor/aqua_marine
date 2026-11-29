// Telas do RH (SCRUM-15 em diante): o que a conferência geral não mede.
// Barra do RH (SCRUM-66): abas, rótulo curto, menu "⋯", ?painel=, ordem do teclado, altura e o acesso sem sessão.
import { expect, type Page, test } from "@playwright/test";

import { abrirTela, janelaDoTeste } from "./medidas";

const barra = "[data-barra-rh]";
const abas = "[data-abas-rh]";

async function caixa(page: Page, seletor: string) {
  const c = await page.locator(seletor).first().boundingBox();
  if (!c) throw new Error(`Sem caixa: ${seletor}`);
  return c;
}

test("barra do RH · uma aba marcada por tela, com o traço azul, e os 4 destinos (66 CA2)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  const destinos = ["/rh/agora", "/rh/desempenho", "/rh/pedidos", "/rh/pausas"];
  for (const [i, estado] of ["agora", "desempenho", "pedidos", "pausas"].entries()) {
    await abrirTela(page, "rh-navegacao", estado);
    const links = page.locator(`${abas} a`);
    expect(await links.evaluateAll((l) => l.map((a) => a.getAttribute("href")))).toEqual(destinos);
    const atual = page.locator(`${abas} a[aria-current="page"]`);
    await expect(atual).toHaveCount(1);
    expect(await atual.getAttribute("href")).toBe(destinos[i]);
    const lado = janela.largura < 768 ? "border-top-color" : "border-bottom-color";
    await expect(atual).toHaveCSS(lado, "rgb(96, 165, 250)");
    const outra = links.nth((i + 1) % 4);
    expect(await outra.evaluate((a, l) => getComputedStyle(a).getPropertyValue(l), lado)).not.toBe("rgb(96, 165, 250)");
  }
});

test("barra do RH · 3ª aba com um rótulo só: longo no PC, curto abaixo de 1200 (66 CA3)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  await abrirTela(page, "rh-navegacao", "agora");
  const longo = page.locator(`${abas} [data-rotulo="longo"]`);
  const curto = page.locator(`${abas} [data-rotulo="curto"]`);
  if (janela.largura >= 1200) {
    await expect(longo).toBeVisible();
    await expect(longo).toHaveText("Pedidos e estoque");
    await expect(curto).toBeHidden();
  } else {
    await expect(curto).toBeVisible();
    await expect(curto).toHaveText("Pedidos");
    await expect(longo).toBeHidden();
  }
});

test("barra do RH · forma por largura: 68 px no PC, duas linhas no tablet, abas embaixo no celular (66 CA8)", async ({
  page,
}, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-navegacao", "agora");
  const topo = await caixa(page, `${barra} > div`);
  const nav = await caixa(page, abas);
  if (janela.largura >= 1200) {
    expect(Math.round(topo.height)).toBe(68);
    expect(Math.round(nav.height)).toBe(68);
  } else if (janela.largura >= 768) {
    // 60 (logo + relógio) + 52 (abas) + a linha de baixo.
    expect(Math.round(topo.height)).toBe(112);
    expect(nav.y).toBeGreaterThan(topo.y + 50);
  } else {
    expect(Math.round(topo.height)).toBe(60);
    // Abas presas no rodapé da janela, 4 colunas.
    expect(Math.round(nav.y + nav.height)).toBe(janela.altura);
    const larguras = await page.locator(`${abas} a`).evaluateAll((l) => l.map((a) => a.getBoundingClientRect().width));
    expect(Math.max(...larguras) - Math.min(...larguras)).toBeLessThan(1);
    // A página rola e a barra de baixo continua no lugar.
    await page.mouse.wheel(0, 400);
    expect(Math.round((await caixa(page, abas)).y + nav.height)).toBe(janela.altura);
  }
});

test("barra do RH · Metas e Exportar põem ?painel= sem trocar de tela nem perder parâmetros (66 CA5)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa || janela.largura < 768, "no celular os botões ficam no menu (teste abaixo)");
  await abrirTela(page, "rh-navegacao", "agora");
  await page.locator(barra).getByRole("button", { name: "Metas" }).click();
  await expect(page).toHaveURL(/\/dev\/telas\/rh-navegacao\?estado=agora&painel=metas$/);
  await page.locator(barra).getByRole("button", { name: "Exportar" }).click();
  await expect(page).toHaveURL(/\?estado=agora&painel=exportar$/);
  // Painel aberto com entrada no histórico: o voltar fecha.
  await page.goBack();
  await expect(page).toHaveURL(/\?estado=agora$/);
});

test("barra do RH · menu ⋯ do celular com Metas e Exportar: abre, fecha fora, com Esc e ao escolher (66 CA4, CA5)", async ({
  page,
}, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.largura >= 768, "só no celular");
  await abrirTela(page, "rh-navegacao", "agora");
  await expect(page.locator(barra).getByRole("button", { name: "Metas", exact: true })).toBeHidden();
  await expect(page.locator(barra).getByRole("button", { name: "Exportar", exact: true })).toBeHidden();

  const mais = page.getByRole("button", { name: "Metas e Exportar" });
  const menu = page.getByRole("menu", { name: "Mais opções" });
  await expect(mais).toHaveAttribute("aria-expanded", "false");
  await mais.click();
  await expect(mais).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("menuitem")).toHaveText(["Metas", "Exportar"]);

  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(mais).toHaveAttribute("aria-expanded", "false");

  await mais.click();
  await page.mouse.click(20, 300);
  await expect(menu).toBeHidden();

  await mais.click();
  await menu.getByRole("menuitem", { name: "Exportar" }).click();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/\?estado=agora&painel=exportar$/);
});

test("barra do RH · o menu ⋯ recebe os itens a mais da tela (66: itens por tela)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.largura >= 768, "só no celular");
  await abrirTela(page, "rh-navegacao", "pausas");
  await page.getByRole("button", { name: "Metas e Exportar" }).click();
  await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(["Metas", "Exportar", "Motivos e regras"]);
});

test("barra do RH · logo leva à Área e o teclado passa por logo, abas, Metas e Exportar (66 CA7)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.largura < 768 || janela.soAvisa, "no celular Metas e Exportar ficam no menu");
  await abrirTela(page, "rh-navegacao", "agora");
  await expect(page.locator(`${barra} a[href="/area"]`)).toHaveCount(1);
  const ordem: string[] = [];
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press("Tab");
    ordem.push(
      await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        return el.getAttribute("href") ?? el.textContent?.trim() ?? "";
      }),
    );
  }
  expect(ordem).toEqual(["/area", "/rh/agora", "/rh/desempenho", "/rh/pedidos", "/rh/pausas", "Metas", "Exportar"]);
  // Foco visível: contorno de 3 px.
  await expect(page.locator(":focus")).toHaveCSS("outline-width", "3px");
});

test("RH sem sessão · qualquer /rh/** leva a /entrar (66 CA1)", async ({ page }, info) => {
  test.skip(info.project.name !== "pc", "uma janela basta");
  for (const rota of ["/rh", "/rh/agora", "/rh/desempenho", "/rh/pedidos", "/rh/pausas"]) {
    await page.goto(rota);
    await expect(page, rota).toHaveURL(/\/entrar$/);
  }
});
