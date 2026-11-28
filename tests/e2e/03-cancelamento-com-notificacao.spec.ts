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

const CARGO = "ALMOXARIFE";

test.describe("Solicitação (motivo substituição) → recrutador assume → cancelamento → notificação ao gestor", () => {
  test("gestor2 solicita, recrutador assume e cancela; gestor2 recebe a notificação", async ({
    browser,
  }) => {
    // 1. gestor2 solicita (motivo "substituição" não exige aprovação da
    //    diretoria: já nasce em "Em aberto").
    const gestor2 = await novaSessao(browser, "gestor2");
    await gestor2.page.getByRole("button", { name: "Solicitar vaga" }).click();
    const sheetSolicitar = sheetAberto(gestor2.page);
    await selecionarPorRotulo(sheetSolicitar, "Cargo", CARGO);
    // motivo já começa em "Substituição" por padrão no formulário
    await sheetSolicitar
      .getByLabel("Justificativa")
      .fill("Teste E2E automatizado: cancelamento + notificação ao gestor.");
    await sheetSolicitar.getByRole("button", { name: "Solicitar vaga" }).click();
    await expect(gestor2.page.getByText("Solicitação enviada ao RH")).toBeVisible();
    await fecharSessao(gestor2.context);

    const vaga = await vagaMaisRecente({ cargo_nome: CARGO });
    expect(vaga.situacao).toBe("em_aberto");

    // 2. Recrutador assume e cancela a vaga.
    const recrutador = await novaSessao(browser, "recrutador");
    const card = cardDaVaga(recrutador.page, vaga.numero);
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Assumir vaga" }).click();
    await expect(recrutador.page.getByText("Vaga assumida")).toBeVisible();

    // "Cancelar vaga" fica dentro do menu "..." do card.
    await card.locator('[data-slot="dropdown-menu-trigger"]').click();
    await recrutador.page.getByRole("menuitem", { name: "Cancelar vaga" }).click();
    const dialogCancelar = dialogAberto(recrutador.page);
    await dialogCancelar
      .getByPlaceholder("Motivo...")
      .fill("Teste E2E: cancelamento automatizado para validar notificação.");
    await dialogCancelar.getByRole("button", { name: "Confirmar" }).click();
    await expect(recrutador.page.getByText("Vaga cancelada")).toBeVisible();
    await fecharSessao(recrutador.context);

    // 3. gestor2 confere a notificação de cancelamento.
    const gestor2depois = await novaSessao(browser, "gestor2");
    await gestor2depois.page.goto("/notificacoes");
    await expect(
      gestor2depois.page.getByText(new RegExp(`${CARGO}.*nº ${vaga.numero}`, "i")).first()
    ).toBeVisible({ timeout: 10_000 });
    await fecharSessao(gestor2depois.context);
  });
});
