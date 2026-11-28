import { defineConfig, devices } from "@playwright/test";
import { carregarEnvLocal } from "./tests/e2e/env";

carregarEnvLocal();

const baseURL = process.env.TEST_BASE_URL ?? "http://localhost:3001";

export default defineConfig({
  testDir: "./tests/e2e",
  // Os fluxos de vaga dependem de estado real no banco e de troca de papel
  // (gestor/diretor/recrutador) em sequência — rodar em paralelo criaria
  // condição de corrida entre specs que mexem na mesma vaga.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "html",
  timeout: 60_000,
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    // Testa o build de produção real (next build && next start), não o dev
    // server — é onde cache/revalidação se comportam de forma diferente.
    command: "npm run build && npm run start",
    url: baseURL,
    reuseExistingServer: true,
    timeout: 180_000,
    env: { PORT: new URL(baseURL).port || "3000" },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
