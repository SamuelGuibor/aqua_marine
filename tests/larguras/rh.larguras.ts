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

// ---------------------------------------------------------------------------
// RH · Agora (SCRUM-67): linha de produção, números, filtro e estados
// ---------------------------------------------------------------------------

const etapa = (page: Page, setor: string) => page.locator(`[data-etapa="${setor}"] button`);

test("Agora · os números do protótipo nas etapas e nos números de hoje (67 CA1)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-agora", "padrao");
  await expect(etapa(page, "inj")).toHaveAttribute(
    "aria-label",
    "Injetora: 76 placas boas de 270, 28% da meta do dia. Rodando. Ver Injetora.",
  );
  await expect(etapa(page, "mon")).toHaveAttribute("aria-label", /^Montagem: 161 placas montadas de 270, 60% da meta do dia\./);
  await expect(etapa(page, "tes")).toHaveAttribute(
    "aria-label",
    /^Teste e Embalagem: 120 placas embaladas de 270, 44% da meta do dia, 12 pacotes; 139 testadas, 86,3% aprovadas\. Pausado · café · 4 min\./,
  );
  const numeros = page.getByRole("region", { name: "Números de hoje" });
  await expect(numeros).toContainText("513,5");
  await expect(numeros).toContainText("96,2%");
  await expect(numeros).toContainText("86,3%");
  await expect(numeros).toContainText("Estoque 3 m");
  await expect(page.getByText("atualizado 09:49:57")).toBeVisible();
  await expect(page.getByRole("button", { name: /% da meta · 270 por dia/ })).toBeVisible();
});

test("Agora · arranjo das etapas por largura e nome curto no tablet (67 CA8)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-agora", "padrao");
  const [a, b, c] = await Promise.all(["inj", "mon", "tes"].map((s) => caixa(page, `[data-etapa="${s}"]`)));
  if (janela.largura >= 768) {
    expect(Math.abs(a.y - c.y)).toBeLessThan(2);
    expect(b.x).toBeGreaterThan(a.x + a.width);
  } else {
    expect(b.y).toBeGreaterThan(a.y + a.height);
    expect(c.y).toBeGreaterThan(b.y + b.height);
  }
  const curto = page.locator('[data-etapa="tes"]').getByText("TESTE & EMB.", { exact: true });
  const longo = page.locator('[data-etapa="tes"]').getByText("TESTE & EMBALAGEM", { exact: true });
  if (janela.largura >= 768 && janela.largura < 1200) {
    await expect(curto).toBeVisible();
    await expect(longo).toBeHidden();
  } else {
    await expect(longo).toBeVisible();
    await expect(curto).toBeHidden();
  }
  // Chips e faixa de teste: só do tablet para cima (no celular ficam no resumo da tela cheia).
  const chip = page.locator('[data-etapa="tes"]').getByText("pacotes", { exact: true });
  if (janela.largura >= 768) await expect(chip).toBeVisible();
  else await expect(chip).toBeHidden();
});

test("Agora · tocar na etapa marca e tocar de novo desmarca; a dica abre uma por vez (67 CA7)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa || janela.largura < 768, "no celular a etapa abre a tela cheia (SCRUM-68)");
  await abrirTela(page, "rh-agora", "padrao");
  await etapa(page, "mon").click();
  await expect(etapa(page, "mon")).toHaveAttribute("aria-pressed", "true");
  await expect(etapa(page, "inj")).toHaveAttribute("aria-pressed", "false");
  await etapa(page, "mon").click();
  await expect(etapa(page, "mon")).toHaveAttribute("aria-pressed", "false");

  const area = page.getByRole("button", { name: /^Área hoje, como é calculado/ });
  const efi = page.getByRole("button", { name: /^Eficiência injetora, como é calculado/ });
  await area.click();
  await expect(area).toHaveAttribute("aria-expanded", "true");
  await efi.click();
  await expect(efi).toHaveAttribute("aria-expanded", "true");
  await expect(area).toHaveAttribute("aria-expanded", "false");
  await efi.click();
  await expect(efi).toHaveAttribute("aria-expanded", "false");
});

test("Agora · filtro de medida 2 m: etapas, chips e estoque (67 CA5)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-agora", "padrao");
  if (janela.largura >= 768) {
    await page.getByRole("button", { name: "2 m", exact: true }).click();
    await expect(page.getByRole("button", { name: "2 m", exact: true })).toHaveAttribute("aria-pressed", "true");
  } else {
    await page.getByRole("button", { name: "Filtros" }).click();
    const folha = page.getByRole("dialog", { name: "Filtros" });
    await folha.getByRole("button", { name: "2 m · 1 m²" }).click();
    await expect(folha.getByRole("button", { name: "2 m · 1 m²" })).toHaveAttribute("aria-pressed", "true");
    await folha.getByRole("button", { name: "Ver resultado" }).click();
    await expect(folha).toBeHidden();
    await expect(page.getByRole("button", { name: "Tirar filtro 2 m" })).toBeVisible();
  }
  await expect(etapa(page, "inj")).toHaveAttribute("aria-label", /^Injetora: 0 placas boas de 270, 0% da meta do dia/);
  await expect(etapa(page, "mon")).toHaveAttribute("aria-label", /^Montagem: 44 placas montadas de 270, 16%/);
  if (janela.largura >= 768) await expect(page.locator('[data-etapa="inj"]').getByText("sem 2 m")).toBeVisible();
  await expect(page.getByRole("region", { name: "Números de hoje" })).toContainText("Estoque 2 m");
  if (janela.largura < 768) {
    await page.getByRole("button", { name: "Tirar filtro 2 m" }).click();
    await expect(etapa(page, "inj")).toHaveAttribute("aria-label", /^Injetora: 76 placas boas/);
  }
});

test("Agora · acima da meta o anel mostra o % real (67 CA6) e a falha para o ponto", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-agora", "meta-batida");
  await expect(page.locator('[data-etapa="inj"] [role="img"]').first()).toHaveAttribute("aria-label", /302 de 270/);
  await expect(page.locator('[data-etapa="inj"]').getByText("112%")).toBeVisible();
  await expect(etapa(page, "mon")).toHaveAttribute("aria-label", /Parado há 12 min · sem motivo/);

  await abrirTela(page, "rh-agora", "sem-atualizar");
  await expect(page.getByText("sem atualizar desde 09:49:57")).toBeVisible();
  await expect(page.locator('[data-ao-vivo="parado"]')).toHaveCount(1);
});

test("Agora · com prefers-reduced-motion o ponto não pulsa (67 CA7)", async ({ page }, info) => {
  test.skip(info.project.name !== "pc", "uma janela basta");
  await abrirTela(page, "rh-agora", "padrao");
  const ponto = page.locator('[data-ao-vivo="vivo"] > span').first();
  await expect(ponto).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(ponto).toHaveCSS("animation-name", "pulso-ao-vivo");
});

// ---------------------------------------------------------------------------
// RH · Agora (SCRUM-68): painéis dos setores e foco por largura
// ---------------------------------------------------------------------------

const painel = (page: Page, setor: string) => page.locator(`section [data-painel="${setor}"]`);

test("Setores · painéis com os números do protótipo, mesas e avisos (68 CA1, CA2)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa || janela.largura < 1200, "os 3 painéis à vista só no PC");
  await abrirTela(page, "rh-agora", "padrao");
  const inj = painel(page, "inj");
  await expect(inj.getByRole("img", { name: "Placas: 76 boas, 3 perdas, 0 vazios." })).toHaveCount(1);
  await expect(inj).toContainText("lote 3 m · 1,5 m²");
  await expect(inj).toContainText("Área114 m²");
  const mon = painel(page, "mon");
  expect(await mon.locator('ul[aria-label="Operadoras"] > li > span:first-child').allTextContents()).toEqual([
    "Helena",
    "Maiara",
    "Maria",
    "Daniel",
  ]);
  await expect(mon.locator('ul[aria-label="Operadoras"] > li').nth(3)).toContainText("sem mesa");
  await expect(mon.locator('ul[aria-label="Mesas"] > li')).toHaveCount(6);
  await expect(mon.locator('[data-mesa="Mesa 5"]')).toContainText("sem operadora");
  await expect(mon.locator('[data-mesa="Mesa 5"]')).toHaveCSS("border-top-style", "dashed");
  await expect(mon).toContainText("Área219,5 m²");
  await expect(mon).toContainText("última 09:49:12");
  const tes = painel(page, "tes");
  await expect(tes).toContainText("139 testadas");
  await expect(tes).toContainText("Reprovadas19");
  await expect(tes).toContainText("Perda13,7%");
  await expect(tes).toContainText("Pacotes12");
  await expect(page.getByRole("button", { name: "Meta de Injetora: 270 por dia. Abrir metas" })).toBeVisible();
});

test("Setores · PC: tocar na etapa realça o painel, esmaece os outros e mostra Ver todos (68 CA3, CA8)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa || janela.largura < 1200, "só no arranjo de PC");
  await abrirTela(page, "rh-agora", "padrao");
  const [a, b, c] = await Promise.all(["inj", "mon", "tes"].map((s) => caixa(page, `section [data-painel="${s}"]`)));
  expect(Math.abs(a.y - b.y) + Math.abs(b.y - c.y)).toBeLessThan(2);
  const verTodos = page.getByRole("button", { name: "Ver todos" });
  await expect(verTodos).toHaveCount(0);

  await etapa(page, "mon").click();
  await expect(etapa(page, "mon")).toHaveAttribute("aria-pressed", "true");
  await expect(painel(page, "mon")).toHaveCSS("border-top-color", "rgb(96, 165, 250)");
  await expect(painel(page, "inj")).toHaveCSS("opacity", "0.45");
  await expect(painel(page, "tes")).toHaveCSS("opacity", "0.45");
  await expect(painel(page, "mon")).toHaveCSS("opacity", "1");
  await verTodos.click();
  await expect(painel(page, "inj")).toHaveCSS("opacity", "1");
  await expect(etapa(page, "mon")).toHaveAttribute("aria-pressed", "false");

  await etapa(page, "tes").click();
  await etapa(page, "tes").click();
  await expect(painel(page, "inj")).toHaveCSS("opacity", "1");
});

test("Setores · tablet: um painel por vez e o seletor sempre com um marcado (68 CA4)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa || janela.largura < 768 || janela.largura >= 1200, "só no arranjo de tablet");
  await abrirTela(page, "rh-agora", "padrao");
  const seletor = page.getByRole("group", { name: "Escolher setor" });
  await expect(seletor.locator('[aria-pressed="true"]')).toHaveText("Injetora");
  await expect(painel(page, "inj")).toBeVisible();
  await expect(painel(page, "mon")).toBeHidden();
  await expect(painel(page, "tes")).toBeHidden();
  await seletor.getByRole("button", { name: "Montagem" }).click();
  await expect(painel(page, "mon")).toBeVisible();
  await expect(painel(page, "inj")).toBeHidden();
  await seletor.getByRole("button", { name: "Montagem" }).click();
  await expect(seletor.locator('[aria-pressed="true"]')).toHaveText("Montagem");
  await etapa(page, "tes").click();
  await expect(seletor.locator('[aria-pressed="true"]')).toHaveText("Teste & Embalagem");
  await expect(painel(page, "tes")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ver todos" })).toBeHidden();
});

test("Setores · celular: a etapa abre a tela cheia, cobre as abas e ‹ Agora fecha (68 CA5)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.largura >= 768, "só no celular");
  await abrirTela(page, "rh-agora", "padrao");
  await expect(page.getByRole("region", { name: "Setores" })).toBeHidden();
  await etapa(page, "mon").click();
  const tela = page.getByRole("dialog", { name: "Montagem" });
  await expect(tela).toBeVisible();
  await expect(tela.getByRole("group", { name: /^Montagem: 161 placas montadas/ })).toBeVisible();
  await expect(tela.locator('[data-painel="mon"]')).toBeVisible();
  // A barra de abas fica coberta.
  const embaixo = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("[data-abas-rh]") !== null, [
    janela.largura / 2,
    janela.altura - 20,
  ]);
  expect(embaixo).toBe(false);
  await tela.getByRole("button", { name: "Agora" }).click();
  await expect(tela).toBeHidden();

  // Aberta direto (?setor=tes): a tela cheia já vem aberta.
  await abrirTela(page, "rh-agora", "foco-tes");
  await expect(page.getByRole("dialog", { name: "Teste & Embalagem" })).toBeVisible();
});

test("Setores · com 3 m a mesa de outra medida esmaece e as operadoras são só as de 3 m (68 CA6)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-agora", "foco-mon-3m");
  const mon = page.locator(janela.largura < 768 ? 'dialog [data-painel="mon"]' : 'section [data-painel="mon"]');
  await expect(mon.locator('[data-mesa="Mesa 1"]')).toHaveCSS("opacity", "0.4");
  await expect(mon.locator('[data-mesa="Mesa 2"]')).toHaveCSS("opacity", "1");
  await expect(mon.locator('ul[aria-label="Operadoras"] > li').first()).toContainText("Maiara");
  await expect(mon.locator('ul[aria-label="Operadoras"] > li').nth(2)).toContainText("Helena21");
});
