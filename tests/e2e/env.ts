import fs from "node:fs";
import path from "node:path";

// Node (e nem o Playwright) não carrega .env.local automaticamente fora do
// processo do Next — então lemos o arquivo manualmente aqui.
export function carregarEnvLocal() {
  const envPath = path.resolve(__dirname, "../../.env.local");
  if (!fs.existsSync(envPath)) return;

  const conteudo = fs.readFileSync(envPath, "utf8");
  for (const linha of conteudo.split("\n")) {
    const match = linha.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    const [, chave, valorBruto] = match;
    if (process.env[chave] !== undefined) continue;
    let valor = valorBruto.trim();
    if (valor.startsWith('"') && valor.endsWith('"')) {
      valor = valor.slice(1, -1);
    }
    process.env[chave] = valor;
  }
}
