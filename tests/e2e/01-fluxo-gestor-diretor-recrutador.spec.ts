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

test.describe("Fluxo A: gestor solicita → diretor aprova → recrutador assume e fecha", () => {
  test("segue o ciclo completo até a aprovação do 1º período de experiência", async ({ browser }) => {
    // 1. Gestor solicita a vaga (motivo que exige aprovação da diretoria).
    const gestor = await novaSessao(browser, "gestor");
    await gestor.page.getByRole("button", { name: "Solicitar vaga" }).click();
    const sheetSolicitar = sheetAberto(gestor.page);
    await selecionarPorRotulo(sheetSolicitar, "Cargo", CARGO);
    await selecionarPorRotulo(sheetSolicitar, "Motivo", "Aumento de Quadro");
    await sheetSolicitar
      .getByLabel("Justificativa")
      .fill("Teste E2E automatizado: fluxo A (gestor → diretor → recrutador).");
    await sheetSolicitar.getByRole("button", { name: "Solicitar vaga" }).click();
    await expect(gestor.page.getByText("Solicitação enviada ao RH")).toBeVisible();
    await fecharSessao(gestor.context);

    const vaga = await vagaMaisRecente({ cargo_nome: CARGO });
    expect(vaga.situacao).toBe("aguardando_diretoria");

    // 2. Diretor aprova a solicitação.
    const diretor = await novaSessao(browser, "diretor");
    await expect(cardDaVaga(diretor.page, vaga.numero)).toBeVisible();
    await cardDaVaga(diretor.page, vaga.numero)
      .getByRole("button", { name: "Aprovar" })
      .click();
    await expect(diretor.page.getByText("Vaga aprovada e liberada para recrutamento")).toBeVisible();
    await fecharSessao(diretor.context);

    // 3. Recrutador assume a vaga, já "em aberto".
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
    await expect(recrutador.page.getByText("Vaga fechada")).toBeVisible();

    // 5. Abre a vaga fechada e aprova o 1º período de experiência.
    await recrutador.page.goto("/vagas");
    await abrirVagaPeloNumero(recrutador.page, vaga.numero);
    await sheetAberto(recrutador.page).getByTitle("Aprovar período").first().click();
    await fecharSheet(recrutador.page);

    await recrutador.page.goto("/vagas");
    await abrirVagaPeloNumero(recrutador.page, vaga.numero);
    await expect(sheetAberto(recrutador.page).getByText("Aprovado").first()).toBeVisible();

    await fecharSessao(recrutador.context);
  });
});
