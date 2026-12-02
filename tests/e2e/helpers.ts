import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";

export type Papel = "admin" | "diretor" | "gestor" | "gestor2" | "recrutador" | "gerente" | "coordenador_rh";

function credenciais(papel: Papel) {
  const prefixo = papel.toUpperCase();
  const email = process.env[`TEST_${prefixo}_EMAIL`];
  const senha = process.env[`TEST_${prefixo}_PASSWORD`];
  if (!email || !senha) {
    throw new Error(
      `Credenciais de teste ausentes para o papel "${papel}" (defina TEST_${prefixo}_EMAIL / TEST_${prefixo}_PASSWORD em .env.local)`
    );
  }
  return { email, senha };
}

export async function loginComo(page: Page, papel: Papel) {
  const { email, senha } = credenciais(papel);
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("textbox", { name: "Senha" }).fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/\/vagas/, { timeout: 15_000 });
}

/**
 * Abre uma sessão isolada (novo contexto de navegador, sem cookies
 * compartilhados) já autenticada como o papel pedido. Usado para os fluxos
 * que exigem trocar de usuário (gestor → diretor → recrutador), evitando
 * depender de um seletor de "sair" no menu do usuário.
 */
export async function novaSessao(browser: Browser, papel: Papel) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await loginComo(page, papel);
  return { context, page };
}

export async function fecharSessao(context: BrowserContext) {
  await context.close();
}

/** Sheet (painel lateral) atualmente aberto, escopando buscas dentro dele. */
export function sheetAberto(page: Page): Locator {
  return page.locator('[data-slot="sheet-content"]');
}

/** Dialog (modal central) atualmente aberto, escopando buscas dentro dele. */
export function dialogAberto(page: Page): Locator {
  return page.locator('[data-slot="dialog-content"]');
}

export async function fecharSheet(page: Page) {
  const fechar = sheetAberto(page).getByRole("button", { name: "Close" });
  if (await fechar.isVisible().catch(() => false)) {
    await fechar.click();
  }
  await sheetAberto(page).waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});
}

/**
 * Seleciona uma opção num <Select> (Base UI) a partir do texto do <Label>
 * logo acima dele, dentro do escopo (sheet/dialog) informado — os selects de
 * vaga-form.tsx não têm associação aria explícita entre label e trigger.
 */
/**
 * Localiza o <Input>/<Textarea> logo após um <Label> sem associação
 * aria/htmlFor explícita (caso dos diálogos de fechar/cancelar/rejeitar
 * vaga em vaga-row-actions.tsx).
 */
export function campoPorRotulo(escopo: Locator, rotulo: string): Locator {
  return escopo.getByText(rotulo, { exact: true }).first().locator("xpath=following-sibling::*[1]");
}

export async function selecionarPorRotulo(escopo: Locator, rotulo: string, opcao: string) {
  const label = escopo.getByText(rotulo, { exact: true }).first();
  // O combobox é irmão do <Label> (ou descendente desse irmão, a depender
  // do formulário) — escopar pelo pai comum cobre os dois casos.
  const container = label.locator("xpath=..");
  const trigger = container.getByRole("combobox");
  await trigger.click();
  await escopo.page().getByRole("option", { name: opcao, exact: true }).click();
}

/** Localiza o card de uma vaga no kanban pelo número (#N · Cargo). */
export function cardDaVaga(page: Page, numero: number): Locator {
  return page.locator("div.cursor-pointer", {
    has: page.locator(`[title^="#${numero} ·"]`),
  });
}

/** Título clicável do card (fora da área dos botões de ação, que fazem stopPropagation). */
export function tituloDaVaga(page: Page, numero: number): Locator {
  return page.locator(`[title^="#${numero} ·"]`);
}

export async function abrirVagaPeloNumero(page: Page, numero: number) {
  await tituloDaVaga(page, numero).click();
  await sheetAberto(page).waitFor({ state: "visible" });
}
