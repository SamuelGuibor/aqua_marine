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

test("Pausas · margem de baixo: 168 px no celular (como Pedidos), a da casca do tablet para cima (77 Por largura)", async ({
  page,
}, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "padrao");
  // Do fim do conteúdo (o registro) ao fim do miolo da casca, com a página rolada até o fim.
  const folga = await page.locator("[data-folga-celular]").evaluate((f) => {
    const grade = f.previousElementSibling as HTMLElement;
    const miolo = f.closest("main") as HTMLElement;
    const r = miolo.getBoundingClientRect();
    const fimDoMiolo = r.top - miolo.scrollTop + Math.max(miolo.scrollHeight, r.height);
    return fimDoMiolo - grade.getBoundingClientRect().bottom;
  });
  if (janela.largura < 768) {
    await expect(page.locator("[data-folga-celular]")).toHaveCSS("height", "64px");
    expect(folga).toBeGreaterThanOrEqual(168);
  } else {
    await expect(page.locator("[data-folga-celular]")).toBeHidden();
    expect(folga).toBeGreaterThanOrEqual(64);
    expect(folga).toBeLessThan(168);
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

// ---------------------------------------------------------------------------
// SCRUM-78 · Classificar parada
// ---------------------------------------------------------------------------

const painel = (page: Page, nome: string) => page.getByRole("dialog", { name: nome });

test("Classificar · abre da linha sem motivo, sem categoria e com Salvar desabilitado (78 CA1)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "padrao");
  await page.locator("[data-sem-motivo] [data-classificar]").click();
  const p = painel(page, "Classificar parada");
  await expect(p).toBeVisible();
  await expect(p.locator("[data-parada]")).toContainText("Injetora");
  await expect(p.locator("[data-parada]")).toContainText("07:52–08:05");
  await expect(p.locator("[data-parada]")).toContainText("13 min");
  await expect(p.getByRole("group", { name: "CATEGORIA" }).locator('[aria-pressed="true"]')).toHaveCount(0);
  await expect(p.locator("[data-salvar-motivo]")).toBeDisabled();
});

test("Classificar · Manutenção pede o motivo da Injetora; Outro libera sem segundo passo (78 CA2)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "classificar");
  const p = painel(page, "Classificar parada");
  await p.getByRole("button", { name: "Manutenção" }).click();
  const motivos = p.getByRole("group", { name: "QUAL MANUTENÇÃO?" });
  await expect(motivos.getByRole("button")).toHaveText([
    "Molde",
    "Resistência / aquecimento",
    "Sistema hidráulico",
    "Bico / canhão",
    "Refrigeração",
    "Painel elétrico",
  ]);
  await expect(p.locator("[data-salvar-motivo]")).toBeDisabled();
  await motivos.getByRole("button", { name: "Molde" }).click();
  await expect(p.locator("[data-salvar-motivo]")).toBeEnabled();
  // Trocar a categoria zera o motivo.
  await p.getByRole("button", { name: "Falta de material" }).click();
  await expect(p.getByRole("group", { name: "FALTOU O QUÊ?" })).toBeVisible();
  await expect(p.locator("[data-salvar-motivo]")).toBeDisabled();
  await p.getByRole("button", { name: "Outro" }).click();
  await expect(p.getByRole("group", { name: /\?$/ })).toHaveCount(0);
  await expect(p.locator("[data-salvar-motivo]")).toBeEnabled();
});

test("Classificar · Cancelar, X (ou ‹ Pausas) e Esc fecham sem gravar; reabrir vem sem categoria (78 CA6)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "classificar-manutencao");
  const p = painel(page, "Classificar parada");
  await expect(p.getByRole("button", { name: "Manutenção" })).toHaveAttribute("aria-pressed", "true");
  await p.getByRole("button", { name: "Cancelar" }).click();
  await expect(p).toBeHidden();
  const abrir = () => page.locator("[data-sem-motivo] [data-classificar]").click();
  await abrir();
  await expect(p.getByRole("group", { name: "CATEGORIA" }).locator('[aria-pressed="true"]')).toHaveCount(0);
  if (janela.largura < 768) await p.getByRole("button", { name: "Pausas" }).click();
  else await p.getByRole("button", { name: "Fechar" }).click();
  await expect(p).toBeHidden();
  await abrir();
  await page.keyboard.press("Escape");
  await expect(p).toBeHidden();
});

test("Classificar · reclassificar abre com a escolha atual marcada (78)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "reclassificar");
  const p = painel(page, "Classificar parada");
  await expect(p.getByRole("button", { name: "Manutenção" })).toHaveAttribute("aria-pressed", "true");
  await expect(p.getByRole("group", { name: "QUAL MANUTENÇÃO?" }).getByRole("button", { name: "Molde" })).toHaveAttribute("aria-pressed", "true");
  await expect(p.locator("[data-salvar-motivo]")).toBeEnabled();
});

test("Classificar · forma por largura: 480 no PC e 1280×800, 440 no tablet em pé, tela cheia no celular; a página de trás não rola (78 CA8)", async ({
  page,
}, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "classificar-pronto");
  const c = await caixa(page, "dialog[open]");
  if (janela.largura >= 1200) expect(Math.round(c.width)).toBe(480);
  else if (janela.largura >= 768) expect(Math.round(c.width)).toBe(440);
  else expect(Math.round(c.width)).toBe(janela.largura);
  expect(Math.round(c.x + c.width)).toBe(janela.largura);
  expect(Math.round(c.height)).toBe(janela.altura);
  await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
  const corpoLargo = await page.locator("dialog[open] > div > div").evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(corpoLargo).toBe(false);
  // Rodapé fixo: Salvar motivo à vista sem rolar o corpo.
  await expect(page.locator("[data-salvar-motivo]")).toBeInViewport();
});

// ---------------------------------------------------------------------------
// SCRUM-79 · Motivos e regras
// ---------------------------------------------------------------------------

const regra = (page: Page, setor: string) => page.locator(`[data-regra="${setor}"]`);

async function abrirMotivos(page: Page, largura: number) {
  if (largura >= 768) await page.locator("[data-abrir-motivos]").click();
  else {
    await page.getByRole("button", { name: "Metas e Exportar" }).click();
    await page.getByRole("menuitem", { name: "Motivos e regras" }).click();
  }
  await expect(painel(page, "Motivos e regras")).toBeVisible();
}

test("Motivos · abre com os minutos e as listas do seed da Injetora (79 CA1)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "padrao");
  await abrirMotivos(page, janela.largura);
  await expect(regra(page, "inj").locator("[data-minutos]")).toHaveText("10 min");
  await expect(regra(page, "mon").locator("[data-minutos]")).toHaveText("15 min");
  await expect(regra(page, "tes").locator("[data-minutos]")).toHaveText("15 min");
  const p = painel(page, "Motivos e regras");
  await expect(p.getByRole("group", { name: "Motivos de Manutenção" }).getByRole("button", { name: /^Desativar/ })).toHaveText([
    "Molde",
    "Resistência / aquecimento",
    "Sistema hidráulico",
    "Bico / canhão",
    "Refrigeração",
    "Painel elétrico",
  ]);
  const refeicao = p.locator('[data-categoria="refeicao"]');
  await expect(refeicao).toContainText("planejada");
  await expect(refeicao.getByRole("button", { name: /^Desativar/ })).toHaveText(["Almoço", "Café"]);
  await expect(p.locator('[data-categoria="outro"]')).toContainText("sem lista · o operador escreve na descrição");
});

test("Motivos · o − não desce de 5 e o + não passa de 60, de 5 em 5 (79 CA2)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "motivos");
  const menos = regra(page, "inj").getByRole("button", { name: /^Menos/ });
  const mais = regra(page, "inj").getByRole("button", { name: /^Mais/ });
  const valor = regra(page, "inj").locator("[data-minutos]");
  await menos.click();
  await expect(valor).toHaveText("5 min");
  await expect(menos).toBeDisabled();
  for (let i = 0; i < 11; i++) await mais.click();
  await expect(valor).toHaveText("60 min");
  await expect(mais).toBeDisabled();
});

test("Motivos · + motivo na Montagem fica só na Montagem; desativar marca a pílula (79 CA5, CA6)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "motivos-montagem");
  const p = painel(page, "Motivos e regras");
  await p.locator('[data-mais-motivo="manutencao"]').click();
  await p.getByPlaceholder("Nome do motivo").fill("Esteira");
  await p.getByRole("button", { name: "Acrescentar" }).click();
  const manut = p.getByRole("group", { name: "Motivos de Manutenção" });
  await expect(manut.getByRole("button", { name: /^Esteira \(novo\)/ })).toBeVisible();
  // Nome repetido não entra.
  await p.locator('[data-mais-motivo="manutencao"]').click();
  await p.getByPlaceholder("Nome do motivo").fill("esteira");
  await p.getByPlaceholder("Nome do motivo").press("Enter");
  await expect(p.getByRole("alert")).toHaveText("Já existe um motivo com esse nome.");
  await p.getByRole("group", { name: "Setor dos motivos" }).getByRole("button", { name: "Injetora" }).click();
  await expect(manut.getByRole("button", { name: /^Esteira/ })).toHaveCount(0);
  await manut.getByRole("button", { name: "Desativar Molde" }).click();
  await expect(manut.getByRole("button", { name: /^Molde: será desativado/ })).toHaveAttribute("aria-pressed", "true");
});

test("Motivos · fechar sem salvar descarta; reabrir mostra o que está gravado (79 CA7)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "padrao");
  await abrirMotivos(page, janela.largura);
  await regra(page, "inj").getByRole("button", { name: /^Mais/ }).click();
  await expect(regra(page, "inj").locator("[data-minutos]")).toHaveText("15 min");
  const p = painel(page, "Motivos e regras");
  if (janela.largura < 768) await p.getByRole("button", { name: "Voltar" }).click();
  else await p.getByRole("button", { name: "Fechar" }).click();
  await expect(p).toBeHidden();
  await abrirMotivos(page, janela.largura);
  await expect(regra(page, "inj").locator("[data-minutos]")).toHaveText("10 min");
});

test("Motivos · Salvar fecha com 'Regras salvas'; o card usa o valor salvo (79 CA3)", async ({ page }, info) => {
  test.skip(janelaDoTeste(info).soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "motivos");
  await page.locator("[data-salvar-regras]").click();
  await expect(painel(page, "Motivos e regras")).toBeHidden();
  await expect(page.getByRole("status")).toHaveText("Regras salvas");
  await abrirTela(page, "rh-pausas", "regras-salvas");
  await expect(page.locator('[data-setor-agora="inj"] [data-linha2]')).toHaveText("avisa depois de 20 min sem contar");
});

test("Motivos · forma por largura: 480 do tablet para cima, tela cheia no celular; só o corpo rola (79 CA8)", async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "ipad-h só avisa");
  await abrirTela(page, "rh-pausas", "motivos-rascunho");
  const c = await caixa(page, "dialog[open]");
  expect(Math.round(c.width)).toBe(janela.largura >= 768 ? 480 : janela.largura);
  expect(Math.round(c.height)).toBe(janela.altura);
  await expect(page.locator("html")).toHaveCSS("overflow-y", "hidden");
  const corpo = page.locator("dialog[open] > div > div").first();
  expect(await corpo.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  expect(await corpo.evaluate((el) => el.scrollWidth > el.clientWidth + 1)).toBe(false);
  await expect(page.locator("[data-salvar-regras]")).toBeInViewport();
  const aviso = page.getByText("Só o RH altera · vai para os tablets");
  if (janela.largura >= 768) await expect(aviso).toBeVisible();
  else await expect(aviso).toBeHidden();
});
