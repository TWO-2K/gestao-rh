import { test, expect } from "@playwright/test";
import {
  novaSessao,
  fecharSessao,
  abrirVagaPeloNumero,
  cardDaVaga,
  sheetAberto,
  dialogAberto,
  fecharSheet,
  selecionarPorRotulo,
  campoPorRotulo,
} from "./helpers";
import { vagaMaisRecente } from "./db";

const CARGO = "ANALISTA DE RH";

test.describe("Fluxo A: gestor solicita → gerente aprova → diretor aprova → RH aprova → recrutador assume e fecha", () => {
  test("segue o ciclo completo até a aprovação do 1º período de experiência", async ({ browser }) => {
    // 1. Gestor solicita a vaga (motivo que exige aprovação da diretoria).
    const gestor = await novaSessao(browser, "gestor");
    await gestor.page.getByRole("button", { name: "Solicitar vaga" }).click();
    const sheetSolicitar = sheetAberto(gestor.page);
    await selecionarPorRotulo(sheetSolicitar, "Cargo", CARGO);
    await selecionarPorRotulo(sheetSolicitar, "Motivo", "Aumento de Quadro");
    await sheetSolicitar
      .getByLabel("Justificativa")
      .fill("Teste E2E automatizado: fluxo A (gestor → gerente → diretor → RH → recrutador).");
    await sheetSolicitar.getByRole("button", { name: "Solicitar vaga" }).click();
    await expect(gestor.page.getByText("Solicitação enviada para aprovação do gerente")).toBeVisible();
    await fecharSessao(gestor.context);

    const vaga = await vagaMaisRecente({ cargo_nome: CARGO });
    expect(vaga.situacao).toBe("pendente_gerente");

    // 2. Gerente aprova a solicitação (aumento de quadro → segue para a diretoria).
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

    // 3. Diretor aprova a solicitação.
    const diretor = await novaSessao(browser, "diretor");
    await expect(cardDaVaga(diretor.page, vaga.numero)).toBeVisible();
    await cardDaVaga(diretor.page, vaga.numero)
      .getByRole("button", { name: "Aprovar" })
      .click();
    await diretor.page
      .locator('[data-slot="alert-dialog-content"]')
      .getByRole("button", { name: "Confirmar aprovação" })
      .click();
    await expect(diretor.page.getByText("Vaga aprovada")).toBeVisible();
    await fecharSessao(diretor.context);

    // 4. Coordenador do RH valida e libera a vaga para recrutamento.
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

    // 5. Recrutador assume a vaga, já "em aberto".
    const recrutador = await novaSessao(browser, "recrutador");
    await expect(cardDaVaga(recrutador.page, vaga.numero)).toBeVisible();
    await cardDaVaga(recrutador.page, vaga.numero)
      .getByRole("button", { name: "Assumir vaga" })
      .click();
    await expect(recrutador.page.getByText("Vaga assumida")).toBeVisible();

    // 4. Fecha a vaga com uma admissão retroativa, pra já cair com o 1º
    //    período de experiência pendente de aprovação.
    await cardDaVaga(recrutador.page, vaga.numero)
      .getByRole("button", { name: "Fechar" })
      .click();
    const dialogFechar = dialogAberto(recrutador.page);
    await campoPorRotulo(dialogFechar, "Candidato(a) aprovado(a)").fill("QA Fluxo A");
    await campoPorRotulo(dialogFechar, "Data de admissão").fill("2026-11-01");
    await dialogFechar.getByRole("button", { name: "Confirmar" }).click();
    await expect(recrutador.page.getByText("Vaga fechada")).toBeVisible({ timeout: 20_000 });

    // 5. Abre a vaga fechada e aprova o 1º período de experiência.
    await recrutador.page.goto("/vagas");
    await abrirVagaPeloNumero(recrutador.page, vaga.numero);
    await sheetAberto(recrutador.page).getByTitle("Aprovar período").first().click();
    await recrutador.page.locator('[data-sonner-toast]').first().waitFor({ state: "hidden", timeout: 10_000 }).catch(() => {});
    await fecharSheet(recrutador.page);

    await recrutador.page.goto("/vagas");
    await abrirVagaPeloNumero(recrutador.page, vaga.numero);
    await expect(sheetAberto(recrutador.page).getByText("Aprovado").first()).toBeVisible();

    await fecharSessao(recrutador.context);
  });
});
