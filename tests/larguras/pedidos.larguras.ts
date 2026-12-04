// RH · Pedidos e estoque (SCRUM-74, 75, 76): o que a conferência geral não mede. Roda na galeria (sem banco):
// números do protótipo, filtro, dicas, folha do celular, quadro × abas de OP, busca, OP aberta, movimentações e os
// formulários. O que grava no banco está nos testes de integração (lib/dominio/estoque-escrita.integracao.test.ts).
import { expect, type Page, test } from "@playwright/test";

import { abrirTela, janelaDoTeste } from "./medidas";

const TELA = "rh-pedidos";
const bloco = (page: Page, nome: string) => page.locator(`[data-bloco="${nome}"]`);
const numero = (page: Page, id: string) => page.locator(`[data-numero="${id}"]`);
const visivel = (page: Page, seletor: string) => page.locator(`${seletor} >> visible=true`);

test("pedidos · números e pacotes por dia do protótipo (74 CA1, CA4; 58 CA8)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "padrao");
  await expect(numero(page, "disponivel")).toContainText("384");
  await expect(numero(page, "disponivel")).toContainText("todas · 3.840 placas");
  await expect(numero(page, "reservado")).toContainText("100");
  await expect(numero(page, "hoje")).toContainText("12");
  await expect(numero(page, "hoje")).toContainText("42% da média · até 09:45");
  await expect(bloco(page, "dia")).toContainText("144 em 7 dias");
  await expect(bloco(page, "dia")).toContainText("média 28,8");
  await expect(page.locator("[data-chip-dado]")).toHaveText("ter 10/11 · 09:45");
});

test("pedidos · situação das colunas: OK, sem dados e abaixo do mínimo (74 CA2)", async ({ page }) => {
  await abrirTela(page, TELA, "padrao");
  const colunas = visivel(page, '[data-bloco="estoque"] button');
  await expect(colunas).toHaveCount(4);
  await expect(colunas.nth(1)).toHaveAttribute("aria-label", /^3 m · 1,5 m²: 384 disponíveis, 100 reservados, situação OK$/);
  await expect(colunas.nth(0)).toHaveAttribute("aria-label", "2 m · 1 m²: sem dados");
  await abrirTela(page, TELA, "varias-ops");
  await expect(visivel(page, '[data-bloco="estoque"] button').nth(0)).toContainText("abaixo do mínimo");
});

test("pedidos · tocar na coluna 3 m filtra, esmaece as outras e troca os números; de novo volta (74 CA3)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "varias-ops");
  const colunas = visivel(page, '[data-bloco="estoque"] button');
  await colunas.nth(0).click();
  await expect(colunas.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(colunas.nth(1)).toHaveCSS("opacity", "0.35");
  await expect(numero(page, "disponivel")).toContainText("2 m · 80 placas");
  await expect(numero(page, "hoje")).toContainText("sem 2 m hoje");
  if (janela.largura >= 768) {
    await expect(page.locator('[data-cabecalho-pedidos] [role="group"] button[aria-pressed="true"]')).toHaveText("2 m");
  } else {
    await expect(page.locator("[data-cabecalho-pedidos]")).toContainText("2 m");
  }
  await colunas.nth(0).click();
  await expect(colunas.nth(0)).toHaveAttribute("aria-pressed", "false");
  await expect(colunas.nth(1)).toHaveCSS("opacity", "1");
  await expect(numero(page, "disponivel")).toContainText("todas");
});

test("pedidos · o i abre a dica no cartão e fecha a anterior (74 CA6)", async ({ page }) => {
  await abrirTela(page, TELA, "padrao");
  const i = (id: string) => numero(page, id).getByRole("button");
  await i("disponivel").click();
  await expect(i("disponivel")).toHaveAttribute("aria-expanded", "true");
  await i("hoje").click();
  await expect(i("hoje")).toHaveAttribute("aria-expanded", "true");
  await expect(i("disponivel")).toHaveAttribute("aria-expanded", "false");
  await expect(numero(page, "hoje")).toContainText("contra a média de 28,8 por dia");
});

test("pedidos · celular: Filtros abre a folha, aplica na hora e o chip ✕ volta para Todas (74 CA7)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).largura >= 768, "só no celular");
  await abrirTela(page, TELA, "padrao");
  await page.getByRole("button", { name: "Filtros" }).click();
  const folha = page.getByRole("dialog", { name: "Filtros" });
  await folha.getByRole("button", { name: "3 m · 1,5 m²" }).click();
  await expect(folha.getByRole("button", { name: "3 m · 1,5 m²" })).toHaveAttribute("aria-pressed", "true");
  await expect(numero(page, "disponivel")).toContainText("3 m · 3.840 placas");
  await folha.getByRole("button", { name: "Ver resultado" }).click();
  await expect(folha).toBeHidden();
  const chip = page.locator("[data-cabecalho-pedidos]").getByRole("button", { name: /3 m/ });
  await chip.click();
  await expect(numero(page, "disponivel")).toContainText("todas");
});

test("pedidos · PC: quadro de 4 colunas com a OP-00015 em Concluídas (75 CA1, CA8)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.largura < 1200, "quadro só do PC (1280×800 incluso)");
  await abrirTela(page, TELA, "padrao");
  await expect(page.locator("[data-quadro-op]")).toBeVisible();
  const col = (e: string) => page.locator(`[data-coluna-op="${e}"]`);
  await expect(col("concluida").locator("[data-op]")).toHaveText(/OP-00015.*Concluída.*Sem cliente.*3 m · 1,5 m².*01\/10\/2026.*100.*\/ 100/);
  await expect(col("concluida").locator("[data-contagem]")).toHaveText("1");
  await expect(col("aberta")).toContainText("nenhuma OP aberta");
  await expect(col("em_producao")).toContainText("nenhuma em produção");
});

test("pedidos · abaixo de 1200: abas com contagem, inicial Todas, e trocar filtra (75 CA2)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.largura >= 1200, "abas só abaixo de 1200");
  await abrirTela(page, TELA, "varias-ops");
  const abas = page.getByRole("tablist", { name: "Estado da OP" }).getByRole("tab");
  await expect(abas).toHaveText(["Abertas2", "Em produção1", "Concluídas1", "Entregues1", "Todas5"]);
  await expect(abas.nth(3)).toHaveAttribute("aria-selected", "true");
  await expect(visivel(page, '[data-bloco="op"] [data-op]')).toHaveCount(5);
  await abas.nth(0).click();
  await expect(visivel(page, '[data-bloco="op"] [data-op]')).toHaveCount(2);
});

test("pedidos · busca por número ou cliente, sem mudar as contagens (75 CA3)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "varias-ops");
  const busca = page.getByRole("searchbox", { name: "Buscar OP ou cliente" });
  await busca.fill("0001");
  await expect(visivel(page, '[data-bloco="op"] [data-op]')).toHaveCount(5);
  await busca.fill("horizonte");
  await expect(visivel(page, '[data-bloco="op"] [data-op]')).toHaveText([/OP-00016/]);
  await busca.fill("zzz");
  await expect(visivel(page, '[data-bloco="op"] :text("nenhuma OP encontrada")').first()).toBeVisible();
  if (janelaDoTeste(info).largura >= 1200) {
    await expect(page.locator("[data-contagem]")).toHaveText(["2", "1", "2"]);
  } else {
    await expect(page.getByRole("tab", { name: /Todas/ })).toHaveText("Todas5");
  }
});

test("pedidos · tocar no card abre a OP; o cabeçalho fica parado e o corpo rola (75 CA4, CA8)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "padrao");
  await visivel(page, '[data-op="OP-00015"]').first().click();
  const painel = page.getByRole("dialog", { name: /OP-00015/ });
  await expect(painel).toBeVisible();
  await expect(painel.locator("[data-atendidos]")).toContainText("100/ 100");
  await expect(painel.locator("[data-atendidos]")).toContainText("1.000 placas");
  await expect(painel.getByRole("list", { name: "Etapas da OP" }).getByRole("listitem")).toHaveText([
    /Criada/,
    /Estoque reservado.*separado para esta OP/,
    /Pacotes atendidos.*100 de 100/,
    /Expedição.*não registrada/,
  ]);
  const caixa = await painel.boundingBox();
  expect(caixa && caixa.height).toBeLessThanOrEqual(janela.altura);
  if (janela.largura >= 1200) expect(Math.round(caixa?.width ?? 0)).toBe(480);
  else if (janela.largura >= 768) expect(Math.round(caixa?.width ?? 0)).toBe(440);
  else expect(Math.round(caixa?.width ?? 0)).toBe(janela.largura);
  const topo = await painel.locator("[data-cabecalho-op]").boundingBox();
  await painel.locator("[data-atendidos]").hover();
  await page.mouse.wheel(0, 600);
  expect((await painel.locator("[data-cabecalho-op]").boundingBox())?.y).toBe(topo?.y);
  // Fecha pelo X (PC e tablet) ou pelo "‹ Pedidos" (celular).
  await painel.getByRole("button", { name: janela.largura >= 768 ? "Fechar" : "Pedidos" }).click();
  await expect(painel).toBeHidden();
});

test("pedidos · movimentações do protótipo, Ver todas e o filtro esmaecendo (76 CA1, CA2)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "padrao");
  const linhas = bloco(page, "mov").locator("li");
  await expect(linhas).toHaveCount(5);
  await expect(linhas.nth(0)).toContainText("10/11 09:45");
  await expect(linhas.nth(0)).toContainText("Pacotes finalizados · Tablet Teste/Embalagem");
  await expect(linhas.nth(0)).toContainText("3 m · 1,5 m²");
  await expect(linhas.locator("[data-quantidade]")).toHaveText(["+12", "+27", "+23", "+25", "+33"]);
  await bloco(page, "mov").getByRole("button", { name: "Ver todas (6)" }).click();
  await expect(linhas).toHaveCount(6);
  await expect(bloco(page, "mov").getByRole("button", { name: "Ver só as 5 últimas" })).toBeVisible();

  await abrirTela(page, TELA, "medida-4");
  await expect(bloco(page, "mov").locator("li > div").first()).toHaveCSS("opacity", "0.35");
  await expect(bloco(page, "mov").locator("li")).toHaveCount(5);
});

test("pedidos · expedição: pacotes do reservado, resumo e confirmação; acima do reservado dá erro no campo (76 CA3, CA4)", async ({
  page,
}, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "expedir");
  const painel = page.getByRole("dialog", { name: /OP-00015/ });
  const campo = painel.getByLabel("Pacotes que saem");
  await expect(campo).toHaveValue("100");
  await campo.fill("101");
  await painel.getByRole("button", { name: "Revisar expedição" }).click();
  await expect(painel).toContainText("Só 100 pacotes estão reservados para esta OP.");
  await campo.fill("100");
  await painel.getByRole("button", { name: "Revisar expedição" }).click();
  await expect(painel.locator("[data-resumo-expedicao]")).toContainText("Saída de 100 pacotes da OP-00015 em 10/11/2026");
  await expect(painel.getByRole("button", { name: "Confirmar expedição" })).toBeVisible();
});

test("pedidos · Nova OP sem medida e sem pacotes mostra o erro no campo (75 CA6)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "nova-op");
  const painel = page.getByRole("dialog", { name: "Nova OP" });
  await painel.getByRole("button", { name: "Criar OP" }).click();
  await expect(painel).toContainText("Escolha a medida.");
  await expect(painel).toContainText("Informe um número inteiro maior que zero.");
  await expect(painel.getByLabel("Pacotes pedidos")).toHaveAttribute("aria-invalid", "true");
});

test("pedidos · Ajustar estoque: Salvar desabilitado sem motivo; placas = pacotes × 10 (76 CA5)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "ajuste");
  const painel = page.getByRole("dialog", { name: "Ajustar estoque" });
  const salvar = painel.getByRole("button", { name: "Salvar ajuste" });
  await expect(salvar).toBeDisabled();
  await painel.getByLabel("Pacotes (+ entra, − sai)").fill("-3");
  await expect(painel.getByLabel("Placas correspondentes")).toHaveValue("-30");
  await painel.getByLabel("Motivo").fill("contagem");
  await expect(salvar).toBeEnabled();
});

test("pedidos · ações de estoque: menu ⋯ do cabeçalho (PC/tablet) e do topo (celular) (74 CA5, 76)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, TELA, "padrao");
  if (janela.largura >= 768) {
    await page.getByRole("button", { name: "Ações de estoque" }).click();
    await expect(page.getByRole("menu", { name: "Ações de estoque" }).getByRole("menuitem")).toHaveText(["Definir mínimos", "Ajustar estoque"]);
  } else {
    await page.getByRole("button", { name: "Metas e Exportar" }).click();
    await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(["Metas", "Exportar", "Definir mínimos", "Ajustar estoque"]);
  }
  await page.getByRole("menuitem", { name: "Definir mínimos" }).click();
  const painel = page.getByRole("dialog", { name: "Definir mínimos" });
  await expect(painel.getByLabel("Mínimo de 3 m · 1,5 m²")).toBeVisible();
});
