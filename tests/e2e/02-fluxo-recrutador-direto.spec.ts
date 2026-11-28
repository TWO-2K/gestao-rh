import { test, expect } from "@playwright/test";
import {
  novaSessao,
  fecharSessao,
  cardDaVaga,
  sheetAberto,
  selecionarPorRotulo,
} from "./helpers";
import { vagaMaisRecente } from "./db";

const CARGO = "AÇOUGUEIRO";
const UNIDADE = "Alcindo Cacela";
const GESTOR = "Gestor Kevin a";

test.describe("Fluxo B: recrutador cria a vaga direto, atribuindo um gestor", () => {
  test("nasce em 'Em aberto' (sem aprovação da diretoria) e aceita liberar/assumir e suspender/reativar", async ({
    browser,
  }) => {
    const recrutador = await novaSessao(browser, "recrutador");

    // 1. Cria a vaga direto (criarVaga sempre nasce em_aberto, por design).
    await recrutador.page.getByRole("button", { name: "Nova vaga" }).click();
    const sheetCriar = sheetAberto(recrutador.page);
    await selecionarPorRotulo(sheetCriar, "Unidade", UNIDADE);
    await selecionarPorRotulo(sheetCriar, "Cargo", CARGO);
    await selecionarPorRotulo(sheetCriar, "Motivo", "Aumento de Quadro");
    await selecionarPorRotulo(sheetCriar, "Gestor solicitante", GESTOR);
    await sheetCriar.getByRole("button", { name: "Criar vaga" }).click();
    await expect(recrutador.page.getByText("Vaga criada com sucesso")).toBeVisible();

    const vaga = await vagaMaisRecente({ cargo_nome: CARGO });
    expect(vaga.situacao).toBe("em_aberto");
    expect(vaga.gestor_nome).toBe(GESTOR);

    await recrutador.page.goto("/vagas");
    const card = cardDaVaga(recrutador.page, vaga.numero);
    await expect(card).toBeVisible();

    // 2. Libera e reassume a vaga.
    await card.getByRole("button", { name: "Liberar" }).click();
    await expect(recrutador.page.getByText("Vaga liberada")).toBeVisible();
    await expect(card.getByRole("button", { name: "Assumir vaga" })).toBeVisible();

    await card.getByRole("button", { name: "Assumir vaga" }).click();
    await expect(recrutador.page.getByText("Vaga assumida")).toBeVisible();

    // 3. Suspende e reativa (ação fica dentro do menu "..." do card).
    //    Recarrega a página entre as duas ações: o botão usa o valor de
    //    "suspensa" ainda não atualizado (prop do server component) em vez
    //    do estado otimista, então clicar de novo rápido demais depois do
    //    toast repete a mesma ação ao invés de alternar — mesma cautela já
    //    necessária manualmente com o sheet de detalhes da vaga.
    await card.locator('[data-slot="dropdown-menu-trigger"]').click();
    await recrutador.page.getByRole("menuitem", { name: "Suspender vaga" }).click();
    await expect(recrutador.page.getByText("Vaga suspensa")).toBeVisible();

    await recrutador.page.goto("/vagas");
    const cardAtualizado = cardDaVaga(recrutador.page, vaga.numero);
    await expect(cardAtualizado.getByText("Suspenso")).toBeVisible();

    await cardAtualizado.locator('[data-slot="dropdown-menu-trigger"]').click();
    await recrutador.page.getByRole("menuitem", { name: "Reativar" }).click();
    await expect(recrutador.page.getByText("Vaga reativada")).toBeVisible();

    await fecharSessao(recrutador.context);
  });
});
