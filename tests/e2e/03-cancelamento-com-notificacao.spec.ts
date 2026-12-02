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
    //    diretoria: depois do gerente aprovar, vai direto para o RH).
    const gestor2 = await novaSessao(browser, "gestor2");
    await gestor2.page.getByRole("button", { name: "Solicitar vaga" }).click();
    const sheetSolicitar = sheetAberto(gestor2.page);
    await selecionarPorRotulo(sheetSolicitar, "Cargo", CARGO);
    // Setor não tem sugestão automática para este cargo/unidade: escolhe a 1ª opção disponível.
    const setorLabel = sheetSolicitar.getByText("Setor", { exact: true }).first();
    await setorLabel.locator("xpath=..").getByRole("combobox").click();
    await gestor2.page.getByRole("option").first().click();
    // motivo já começa em "Substituição" por padrão no formulário
    await sheetSolicitar.getByLabel("Colaborador(a) a ser substituído(a)").fill("Funcionário QA Fluxo C");
    await sheetSolicitar
      .getByLabel("Justificativa")
      .fill("Teste E2E automatizado: cancelamento + notificação ao gestor.");
    await sheetSolicitar.getByRole("button", { name: "Solicitar vaga" }).click();
    await expect(gestor2.page.getByText("Solicitação enviada para aprovação do gerente")).toBeVisible();
    await fecharSessao(gestor2.context);

    const vaga = await vagaMaisRecente({ cargo_nome: CARGO });
    expect(vaga.situacao).toBe("pendente_gerente");

    // 2. Gerente aprova (substituição → vai direto para aguardando_rh).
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

    // 3. Coordenador do RH valida e libera a vaga para recrutamento.
    const rh = await novaSessao(browser, "coordenador_rh");
    await expect(cardDaVaga(rh.page, vaga.numero)).toBeVisible();
    await cardDaVaga(rh.page, vaga.numero)
      .getByRole("button", { name: "Aprovar" })
      .click();
    await rh.page
      .locator('[data-slot="alert-dialog-content"]')
      .getByRole("button", { name: "Confirmar aprovação" })
      .click();
    await expect(rh.page.getByText("Vaga aprovada e liberada para recrutamento")).toBeVisible();
    await fecharSessao(rh.context);

    // 4. Recrutador assume e cancela a vaga.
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

    // 5. gestor2 confere a notificação de cancelamento.
    const gestor2depois = await novaSessao(browser, "gestor2");
    await gestor2depois.page.goto("/notificacoes");
    await expect(
      gestor2depois.page.getByText(new RegExp(`${CARGO}.*nº ${vaga.numero}`, "i")).first()
    ).toBeVisible({ timeout: 10_000 });
    await fecharSessao(gestor2depois.context);
  });
});
