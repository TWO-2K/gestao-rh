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
    await expect(gestor.page.getByText("Solicitação enviada ao RH")).toBeVisible();
    await fecharSessao(gestor.context);

    const vaga = await vagaMaisRecente({ cargo_nome: CARGO });
    expect(vaga.situacao).toBe("aguardando_diretoria");

    const motivoRejeicao = "Teste E2E: rejeição automatizada para validar notificação.";

    // 2. Diretor rejeita a solicitação com um motivo.
    const diretor = await novaSessao(browser, "diretor");
    const card = cardDaVaga(diretor.page, vaga.numero);
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Rejeitar" }).click();
    const dialogRejeitar = dialogAberto(diretor.page);
    await dialogRejeitar.getByPlaceholder("Motivo...").fill(motivoRejeicao);
    await dialogRejeitar.getByRole("button", { name: "Confirmar" }).click();
    await expect(diretor.page.getByText("Vaga rejeitada")).toBeVisible();
    await fecharSessao(diretor.context);

    // 3. Gestor confere a notificação de rejeição.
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
});
