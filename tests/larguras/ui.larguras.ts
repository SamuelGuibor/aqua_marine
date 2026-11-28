// Conferência de larguras da galeria de componentes /dev/ui (SCRUM-26 CA8), em toda janela.
// /dev/ui não é tela (não está em lib/telas/registro.ts): rola na vertical em todas as janelas,
// então aqui se confere rolagem horizontal, alvo de toque e texto mínimo, mais os critérios
// do card que dependem do navegador (CA2, CA3, CA4, CA5).
import { expect, type Page, test } from "@playwright/test";

import type { NomeDeJanela } from "../../lib/telas/janelas";
import type { ExcecaoDeToque } from "../../lib/telas/registro";
import { cobrar, janelaDoTeste, medir, TEXTO_MINIMO } from "./medidas";

const NOME = "ui";

const EXCECOES: readonly ExcecaoDeToque[] = [
  {
    seletor: "[data-alvo-fixo] *",
    motivo: "amostras de altura fixa (40 e 44) da galeria, abaixo do alvo do celular de propósito",
  },
  {
    seletor: "[data-simulado]",
    motivo: "amostra do estado pressionado: o scale(.98) encolhe a caixa medida",
  },
];

const ALTURA_DO_H_TOQUE: Record<NomeDeJanela, number> = {
  pc: 40,
  "tablet-h": 44,
  "tablet-v": 44,
  "rh-tablet": 44,
  celular: 48,
  "ipad-h": 44,
};

async function abrirGaleria(page: Page) {
  const resposta = await page.goto("/dev/ui");
  expect(resposta?.status(), "status da galeria").toBe(200);
  await page.locator('[data-galeria="ui"]').waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

test(`${NOME} · sem rolagem horizontal`, async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  await abrirGaleria(page);
  const { larguraDemais } = await medir(page, janela, EXCECOES);
  cobrar(info, janela, NOME, "Rolagem horizontal", larguraDemais);
});

test(`${NOME} · alvo de toque`, async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.alvoMinimo === null, "o alvo de toque não é conferido nesta janela");
  await abrirGaleria(page);
  const { alvosPequenos } = await medir(page, janela, EXCECOES);
  cobrar(info, janela, NOME, "Alvo de toque pequeno", alvosPequenos);
});

test(`${NOME} · texto de pelo menos ${TEXTO_MINIMO} px`, async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "o texto não é conferido nesta janela");
  await abrirGaleria(page);
  const { textosPequenos } = await medir(page, janela, EXCECOES);
  cobrar(info, janela, NOME, `Texto abaixo de ${TEXTO_MINIMO} px`, textosPequenos);
});

test(`${NOME} · Botao com h-toque tem a altura da janela (CA2)`, async ({ page }, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "janela que só avisa");
  await abrirGaleria(page);
  const botao = page.locator('[data-amostra="botao-toque"]');
  expect((await botao.boundingBox())?.height).toBe(ALTURA_DO_H_TOQUE[janela.nome]);
});

test(`${NOME} · Contador em zero e no máximo (CA3)`, async ({ page }, info) => {
  test.skip(info.project.name !== "pc", "uma janela basta");
  await abrirGaleria(page);
  const menos = page.getByRole("button", { name: "Tirar um", exact: true }).first();
  await expect(menos).toBeDisabled();
  await expect(menos).toHaveCSS("opacity", "0.4");

  const mais = page.getByRole("button", { name: "Somar um minuto" });
  await mais.click();
  await expect(mais).toBeDisabled();
  await expect(page.getByText("aoMudar chamado 1 vez")).toBeVisible();
  // Desabilitado: clicar não chama aoMudar.
  await mais.click({ force: true });
  await expect(page.getByText("aoMudar chamado 1 vez")).toBeVisible();
});

test(`${NOME} · pílula longa corta com reticências (CA4)`, async ({ page }, info) => {
  test.skip(info.project.name !== "pc", "uma janela basta");
  await abrirGaleria(page);
  const caixa = page.locator('[data-amostra="pilula-200"]');
  const medidas = await caixa.evaluate((el) => {
    const pilula = el.firstElementChild as HTMLElement;
    const texto = pilula.lastElementChild as HTMLElement;
    const estilo = getComputedStyle(texto);
    return {
      caixa: el.getBoundingClientRect().right,
      pilula: pilula.getBoundingClientRect().right,
      altura: pilula.getBoundingClientRect().height,
      cortado: texto.scrollWidth > texto.clientWidth,
      reticencias: estilo.textOverflow,
    };
  });
  expect(medidas.pilula).toBeLessThanOrEqual(medidas.caixa);
  expect(medidas.cortado).toBe(true);
  expect(medidas.reticencias).toBe("ellipsis");
  expect(medidas.altura).toBeLessThan(40);
});

test(`${NOME} · campo com erro liga aria-invalid e aria-describedby (CA5)`, async ({ page }, info) => {
  test.skip(info.project.name !== "pc", "uma janela basta");
  await abrirGaleria(page);
  const campo = page.getByLabel("Nome", { exact: true }).nth(2);
  await expect(campo).toHaveAttribute("aria-invalid", "true");
  await expect(campo).toHaveAccessibleDescription("Já existe um tablet com esse nome.");

  const olho = page.getByRole("button", { name: "Mostrar a senha" }).first();
  const senha = page.getByLabel("Senha de acesso");
  await expect(senha).toHaveAttribute("type", "password");
  await olho.click();
  await expect(senha).toHaveAttribute("type", "text");
  await expect(page.getByRole("button", { name: "Esconder a senha" }).first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Todo botão e link tem nome acessível.
  const semNome = await page.evaluate(() =>
    Array.from(document.querySelectorAll("button, a"))
      .filter((el) => !(el.textContent?.trim() || el.getAttribute("aria-label")))
      .map((el) => el.outerHTML.slice(0, 80)),
  );
  expect(semNome).toEqual([]);
});

test(`${NOME} · TabelaCartoes: cabeçalho na tabela, rótulos no cartão, uma linha só no DOM`, async ({
  page,
}, info) => {
  const janela = janelaDoTeste(info);
  test.skip(janela.soAvisa, "janela que só avisa");
  await abrirGaleria(page);
  const tabela = page.getByRole("list", { name: "Tablets" });
  await expect(tabela.getByRole("listitem")).toHaveCount(3);
  const cabecalho = tabela.locator("xpath=preceding-sibling::div[@aria-hidden='true']");
  await expect(cabecalho).toHaveCSS("display", janela.largura >= 768 ? "grid" : "none");

  const mesas = page.getByRole("list", { name: "Mesas" });
  const rotulo = mesas.getByText("Operadora", { exact: true }).first();
  // Na tabela (1280 para cima) o rótulo da célula fica só para o leitor de tela.
  expect(await rotulo.evaluate((el) => el.getBoundingClientRect().width > 1)).toBe(janela.largura < 1280);

  // Tocar seleciona.
  const injetora = tabela.getByRole("button", { name: /Tablet Injetora/ });
  await injetora.click();
  await expect(injetora).toHaveAttribute("aria-pressed", "true");
});

test(`${NOME} · foto`, { tag: "@foto" }, async ({ page }, info) => {
  // `npm run fotos -- <tela>` é para as telas registradas.
  test.skip(Boolean(process.env.TELA), "fotos de uma tela só");
  const janela = janelaDoTeste(info);
  await abrirGaleria(page);
  await page.screenshot({ path: `fotos/${NOME}/${NOME}--${janela.nome}.png`, fullPage: true });
});
