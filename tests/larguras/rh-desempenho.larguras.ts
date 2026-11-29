// RH · Desempenho (SCRUM-70 a 73): o que a conferência geral não mede, sobre a galeria `rh-desempenho`.
import { expect, type Page, test } from "@playwright/test";

import { abrirTela, janelaDoTeste } from "./medidas";

const TELA = "rh-desempenho";

async function caixa(page: Page, seletor: string) {
  const c = await page.locator(seletor).first().boundingBox();
  if (!c) throw new Error(`Sem caixa: ${seletor}`);
  return c;
}

const semRolagemHorizontal = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

test("desempenho · título, selo, números e metas do protótipo (70 CA1 e CA2)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "padrao");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Novembro de 2026");
  await expect(page.getByText("5 dias · até 09/11")).toBeVisible();
  const numeros = page.getByRole("region", { name: "Números do período" });
  for (const t of ["4.640", "7.313", "1,58 m² por placa", "5,34%", "262 placas", "137h51", "96,7% · 4h41 parado"]) {
    await expect(numeros.getByText(t, { exact: true })).toBeVisible();
  }
  const inj = page.locator('[data-meta="inj"]');
  await expect(inj).toHaveAttribute("aria-label", /1\.504 de 5\.670, 27% da meta do mês, à frente.*faz 301 por dia, precisa 278 por dia; fecha em 6\.016.*Abrir metas\.$/);
  await expect(inj).toContainText("à frente");
  await expect(page.locator('[data-meta="mon"]')).toContainText("6.784");
  await expect(page.locator('[data-meta="tes"]')).toContainText("5.760");
  expect(await semRolagemHorizontal(page)).toBe(true);
});

test("desempenho · ordem dos blocos: metas antes dos números só no celular (70 tabela)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "padrao");
  const metas = await caixa(page, '[data-bloco="metas"]');
  const numeros = await caixa(page, 'section[aria-label="Números do período"]');
  if (janela.largura < 768) expect(metas.y).toBeLessThan(numeros.y);
  else expect(numeros.y).toBeLessThan(metas.y);
});

test("desempenho · cartão de meta abre ?painel=metas (70 CA3)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "padrao");
  await page.locator('[data-meta="mon"]').click();
  await expect(page).toHaveURL(/painel=metas/);
});

test("desempenho · 3 m troca os números e Montagem esmaece as outras metas (70 CA4)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "medida-3");
  const numeros = page.getByRole("region", { name: "Números do período" });
  for (const t of ["Placas boas", "Participação", "2.343", "3.514,5", "das 3.136 placas"]) {
    await expect(numeros.getByText(t, { exact: true })).toBeVisible();
  }
  await abrirTela(page, TELA, "setor-mon");
  await expect(page.locator('[data-meta="inj"]')).toHaveAttribute("data-esmaecido", "true");
  await expect(page.locator('[data-meta="tes"]')).toHaveAttribute("data-esmaecido", "true");
  await expect(page.locator('[data-meta="mon"]')).not.toHaveAttribute("data-esmaecido", "true");
});

test("desempenho · Hoje fica em Agora e Trimestre sem dados volta para o mês (70 CA5)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "hoje");
  await expect(page.getByText("Hoje fica em Agora")).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir Agora" })).toHaveAttribute("href", "/rh/agora");
  await expect(page.locator('[data-bloco="metas"]')).toHaveCount(0);
  await abrirTela(page, TELA, "trimestre");
  await expect(page.getByText("Sem dados", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ver novembro" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Novembro de 2026");
});

test("desempenho · celular: botão Filtros com o selo e a folha com os cinco grupos (70 CA6)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.largura >= 768, "só no celular");
  await abrirTela(page, TELA, "folha");
  const folha = page.getByRole("dialog", { name: "Filtros" });
  await expect(folha).toBeVisible();
  for (const g of ["Período", "Medida", "Setor", "Operadora", "Origem"]) await expect(folha.getByRole("group", { name: g })).toBeVisible();
  await folha.getByRole("button", { name: "Ver resultado" }).click();
  // Período 7 dias + 3 m = 2 filtros ativos.
  await expect(page.getByRole("button", { name: "Filtros, 2 ativos" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tirar filtro 3 m" })).toBeVisible();
});

test("desempenho · PC e tablet: Mais filtros abre a caixa de 420 px (70 tabela)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.largura < 768 || janela.soAvisa, "do tablet para cima");
  await abrirTela(page, TELA, "mais-filtros");
  const c = await caixa(page, '[role="dialog"][aria-label="Mais filtros"]');
  expect(Math.round(c.width)).toBe(420);
  expect(c.x + c.width).toBeLessThanOrEqual(janela.largura);
});

test("desempenho · por dia: colunas, leitura e dia tocado (71 CA1 e CA2)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "padrao");
  const bloco = page.locator('[data-bloco="por-dia"]');
  const leitura = bloco.locator("[data-leitura-dia]");
  await expect(leitura).toHaveText("4 de 5 dias na meta · média 627/dia");
  const colunas = bloco.getByRole("group", { name: /Produção por dia/ }).getByRole("button");
  await expect(colunas).toHaveCount(5);
  await expect(colunas.nth(3)).toHaveAttribute("aria-label", /06\/11 sexta: 415 placas, abaixo da meta/);
  await colunas.nth(4).click();
  await expect(leitura).toHaveText("09/11 · 660 placas · 1.057,5 m² · ▲ 59%");
  await expect(colunas.nth(4)).toHaveAttribute("aria-pressed", "true");
  await colunas.nth(4).click();
  await expect(leitura).toHaveText("4 de 5 dias na meta · média 627/dia");
});

test("desempenho · matriz: invertida só no celular, células e origem (71 CA4, CA5 e CA7)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "padrao");
  const porSetor = page.getByRole("group", { name: "Registros por setor e dia" });
  const porDia = page.getByRole("group", { name: "Registros por dia e setor" });
  if (janela.largura < 768) {
    await expect(porSetor).toBeHidden();
    await expect(porDia).toBeVisible();
  } else {
    await expect(porSetor).toBeVisible();
    await expect(porDia).toBeHidden();
  }
  const visivel = janela.largura < 768 ? porDia : porSetor;
  await expect(visivel.getByRole("button", { name: /^Injetora, 09\/11 segunda: 276 placas, 102% da meta, lançado pelo tablet/ })).toHaveCount(1);
  await expect(visivel.getByRole("button", { name: /^Montagem, 09\/11 segunda: 390 placas, 144% da meta/ })).toHaveCount(1);
  await expect(visivel.getByRole("button", { name: /^Montagem, 06\/11 sexta: 185 placas, 69% da meta, abaixo/ })).toHaveCount(1);
  await expect(visivel.getByRole("button", { name: /^Montagem, 05\/11 quinta: 315 placas, .*lançado pela Administração/ })).toHaveCount(1);
  await expect(visivel.getByRole("button")).toHaveCount(15);
});

test("desempenho · tocar na célula abre o registro com ?registro=inj-0911 (71 CA6, 73 CA1 e CA3)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "padrao");
  const nome = janela.largura < 768 ? "Registros por dia e setor" : "Registros por setor e dia";
  await page.getByRole("group", { name: nome }).getByRole("button", { name: /^Injetora, 09\/11/ }).click();
  const painel = page.locator("dialog[open]");
  await expect(painel).toBeVisible();
  await expect(painel.locator("[data-cabecalho-registro]")).toContainText("09/11");
  await expect(painel.locator("[data-cabecalho-registro]")).toContainText("segunda");
  // O painel do registro tem 480 px no PC, 440 no tablet e é tela cheia no celular.
  const c = await caixa(page, "dialog[open]");
  if (janela.largura >= 1200) expect(Math.round(c.width)).toBe(480);
  else if (janela.largura >= 768) expect(Math.round(c.width)).toBe(440);
  else expect(Math.round(c.width)).toBe(janela.largura);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("desempenho · registro da Injetora 09/11 com os números do protótipo (73 CA1)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "registro-inj");
  const painel = page.locator("dialog[open]");
  await expect(painel.locator("[data-etiquetas]")).toContainText("07:09 → 17:51");
  for (const t of ["10h34", "2 m · 1 m²", "3 m · 1,5 m²", "Tablet Injetora"]) await expect(painel.locator("[data-etiquetas]")).toContainText(t);
  for (const t of ["97,9%", "2,1%", "400 m²", "26/h", "564"]) await expect(painel.getByText(t, { exact: true }).first()).toBeVisible();
  await expect(painel.getByRole("button", { name: "Corrigir este registro" })).toBeVisible();
  // O corpo rola; a página de trás não.
  expect(await page.evaluate(() => getComputedStyle(document.querySelector("dialog[open]")!).position)).toBe("fixed");
});

test("desempenho · Montagem por operadora, Teste com caninho e cabeçote, anel 144% (73 CA2)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "registro-mon");
  const painel = page.locator("dialog[open]");
  await expect(painel.getByRole("img", { name: /Montadas por operadora\. Maiara: 170/ })).toHaveCount(1);
  await expect(painel.getByRole("img", { name: /390 montadas de 270, 144% da meta do dia/ })).toHaveCount(1);
  await abrirTela(page, TELA, "registro-tes");
  const tes = page.locator("dialog[open]");
  await expect(tes.getByText("Caninho", { exact: true })).toBeVisible();
  await expect(tes.getByText("41", { exact: true })).toBeVisible();
  await expect(tes.getByText("32", { exact: true })).toBeVisible();
});

test("desempenho · RH vê o registro sem corrigir; Admin vê corrigir e revisar (73 CA7)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "registro-rh");
  await expect(page.locator("dialog[open]").getByRole("button", { name: "Corrigir este registro" })).toHaveCount(0);
  await abrirTela(page, TELA, "registro-revisar");
  await expect(page.locator("dialog[open]").getByRole("button", { name: "Marcar como revisado" })).toBeVisible();
});

test("desempenho · salvar sem motivo mostra o erro no campo (73 CA4)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "corrigir");
  const painel = page.locator("dialog[open]");
  await painel.getByRole("button", { name: "Salvar correção" }).click();
  await expect(painel.getByText("Escreva o motivo da correção.")).toBeVisible();
  await expect(painel.locator("[data-formulario-correcao]")).toBeVisible();
});

test("desempenho · composição: abas no celular, um grupo por vez (72 CA6)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "padrao");
  const bloco = page.locator('[data-bloco="composicao"]');
  const abas = bloco.getByRole("tablist");
  if (janela.largura < 768) {
    await expect(abas).toBeVisible();
    await expect(bloco.locator('[data-grupo="med"]')).toBeVisible();
    await expect(bloco.locator('[data-grupo="ops"]')).toBeHidden();
    await abas.getByRole("tab", { name: "Operadoras" }).click();
    await expect(abas.getByRole("tab", { name: "Operadoras" })).toHaveAttribute("aria-selected", "true");
    await expect(bloco.locator('[data-grupo="ops"]')).toBeVisible();
    await expect(bloco.locator('[data-grupo="med"]')).toBeHidden();
  } else {
    await expect(abas).toBeHidden();
    for (const g of ["med", "ops", "set"]) await expect(bloco.locator(`[data-grupo="${g}"]`)).toBeVisible();
  }
  await expect(page.locator('[data-bloco="eficiencia"]').getByRole("img")).toHaveCount(6);
});

test("desempenho · mês cheio: gráfico e matriz rolam por dentro, a página não (71 CA8)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "mes-cheio");
  expect(await semRolagemHorizontal(page)).toBe(true);
  const rola = page.locator('[data-bloco="por-dia"] [data-rola-de-lado]');
  const { largura, conteudo, esquerda } = await rola.evaluate((el) => ({ largura: el.clientWidth, conteudo: el.scrollWidth, esquerda: el.scrollLeft }));
  expect(conteudo).toBeGreaterThan(largura);
  // O dia mais recente à vista.
  expect(esquerda + largura).toBeGreaterThanOrEqual(conteudo - 2);
});
