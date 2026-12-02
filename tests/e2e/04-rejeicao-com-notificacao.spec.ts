import { test, expect } from "@playwright/test";
import {
  novaSessao,
  fecharSessao,
  cardDaVaga,
  sheetAberto,
  dialogAberto,
  selecionarPorRotulo,
} from "./helpers";
import { vagaMaisRecente } from "./db";

const CARGO = "ASSISTENTE ADMINISTRATIVO";
const CARGO_REJEICAO_GERENTE = "AUXILIAR DE SERVIÇOS GERAIS";

test.describe("Solicitação (motivo aumento de quadro) → rejeição pela diretoria → notificação ao gestor", () => {
  test("diretor rejeita e o gestor recebe a notificação com o motivo", async ({ browser }) => {
    // 1. Gestor solicita uma vaga que precisa de aprovação da diretoria.
    const gestor = await novaSessao(browser, "gestor");
    await gestor.page.getByRole("button", { name: "Solicitar vaga" }).click();
    const sheetSolicitar = sheetAberto(gestor.page);
    await selecionarPorRotulo(sheetSolicitar, "Cargo", CARGO);
    await selecionarPorRotulo(sheetSolicitar, "Motivo", "Aumento de Quadro");
    await sheetSolicitar
      .getByLabel("Justificativa")
      .fill("Teste E2E automatizado: rejeição pela diretoria + notificação.");
    await sheetSolicitar.getByRole("button", { name: "Solicitar vaga" }).click();
    await expect(gestor.page.getByText("Solicitação enviada para aprovação do gerente")).toBeVisible({
      timeout: 10_000,
    });
    await fecharSessao(gestor.context);

    const vaga = await vagaMaisRecente({ cargo_nome: CARGO });
    expect(vaga.situacao).toBe("pendente_gerente");

    const motivoRejeicao = "Teste E2E: rejeição automatizada para validar notificação.";

    // 2. Gerente aprova a solicitação (pré-requisito para chegar à diretoria).
    const gerente = await novaSessao(browser, "gerente");
    await expect(cardDaVaga(gerente.page, vaga.numero)).toBeVisible();
    await cardDaVaga(gerente.page, vaga.numero)
      .getByRole("button", { name: "Aprovar" })
      .click();
    await gerente.page
      .locator('[data-slot="alert-dialog-content"]')
      .getByRole("button", { name: "Confirmar aprovação" })
      .click();
    await expect(gerente.page.getByText("Vaga aprovada")).toBeVisible();
    await fecharSessao(gerente.context);

    // 3. Diretor rejeita a solicitação com um motivo.
    const diretor = await novaSessao(browser, "diretor");
    const card = cardDaVaga(diretor.page, vaga.numero);
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Rejeitar" }).click();
    const dialogRejeitar = dialogAberto(diretor.page);
    await dialogRejeitar.getByPlaceholder("Motivo...").fill(motivoRejeicao);
    await dialogRejeitar.getByRole("button", { name: "Confirmar" }).click();
    await expect(diretor.page.getByText("Vaga rejeitada")).toBeVisible();
    await fecharSessao(diretor.context);

    // 4. Gestor confere a notificação de rejeição.
    const gestorDepois = await novaSessao(browser, "gestor");
    await gestorDepois.page.goto("/notificacoes");
    await expect(
      gestorDepois.page.getByText("Solicitação de vaga rejeitada").first()
    ).toBeVisible({ timeout: 10_000 });
    await expect(
      gestorDepois.page.getByText(new RegExp(`${CARGO}.*nº ${vaga.numero}`, "i")).first()
    ).toBeVisible();
    await fecharSessao(gestorDepois.context);
  });

  test("gerente rejeita direto na etapa pendente_gerente e o gestor recebe a notificação", async ({
    browser,
  }) => {
    // 1. Gestor solicita uma vaga.
    const gestor = await novaSessao(browser, "gestor");
    await gestor.page.getByRole("button", { name: "Solicitar vaga" }).click();
    const sheetSolicitar = sheetAberto(gestor.page);
    await selecionarPorRotulo(sheetSolicitar, "Cargo", CARGO_REJEICAO_GERENTE);
    await selecionarPorRotulo(sheetSolicitar, "Setor", "LIMPEZA");
    await selecionarPorRotulo(sheetSolicitar, "Motivo", "Aumento de Quadro");
    await sheetSolicitar
      .getByLabel("Justificativa")
      .fill("Teste E2E automatizado: rejeição pelo gerente + notificação.");
    await sheetSolicitar.getByRole("button", { name: "Solicitar vaga" }).click();
    await expect(gestor.page.getByText("Solicitação enviada para aprovação do gerente")).toBeVisible({
      timeout: 10_000,
    });
    await fecharSessao(gestor.context);

    const vaga = await vagaMaisRecente({ cargo_nome: CARGO_REJEICAO_GERENTE });
    expect(vaga.situacao).toBe("pendente_gerente");

    const motivoRejeicao = "Teste E2E: rejeição pelo gerente para validar notificação.";

    // 2. Gerente rejeita a solicitação com um motivo.
    const gerente = await novaSessao(browser, "gerente");
    const card = cardDaVaga(gerente.page, vaga.numero);
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Rejeitar" }).click();
    const dialogRejeitar = dialogAberto(gerente.page);
    await dialogRejeitar.getByPlaceholder("Motivo...").fill(motivoRejeicao);
    await dialogRejeitar.getByRole("button", { name: "Confirmar" }).click();
    await expect(gerente.page.getByText("Vaga rejeitada")).toBeVisible();
    await fecharSessao(gerente.context);

    // 3. Gestor confere a notificação de rejeição pelo gerente.
    const gestorDepois = await novaSessao(browser, "gestor");
    await gestorDepois.page.goto("/notificacoes");
    await expect(
      gestorDepois.page.getByText("Solicitação de vaga rejeitada pelo gerente").first()
    ).toBeVisible({ timeout: 10_000 });
    await expect(
      gestorDepois.page
        .getByText(new RegExp(`${CARGO_REJEICAO_GERENTE}.*nº ${vaga.numero}`, "i"))
        .first()
    ).toBeVisible();
    await fecharSessao(gestorDepois.context);
  });
});
