import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const command = process.platform === "win32" ? "npx.cmd" : "npx";
const result = spawnSync(
  command,
  ["supabase", "gen", "types", "typescript", "--remote", "--schema", "public"],
  { cwd: root, encoding: "utf8", shell: process.platform === "win32" }
);

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);

if (result.error) {
  console.error(`Não foi possível executar a Supabase CLI: ${result.error.message}`);
  process.exit(1);
}

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

if (!result.stdout.includes("export type Database =")) {
  console.error("A saída da CLI não parece conter os tipos do banco; arquivo atual preservado.");
  process.exit(1);
}

writeFileSync(path.join(root, "src/types/database.generated.ts"), result.stdout, "utf8");
console.log("Tipos do Supabase remoto atualizados em src/types/database.generated.ts.");
