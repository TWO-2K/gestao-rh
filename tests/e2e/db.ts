import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Cliente admin (service role) usado só pelos testes para localizar com
 * certeza a vaga que acabamos de criar/solicitar via UI — o kanban não
 * expõe nenhum identificador único e estável o suficiente antes de a gente
 * saber o número que o banco gerou.
 */
function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY ausentes em .env.local");
  }
  return createClient<Database>(url, key);
}

export async function vagaMaisRecente(filtro: { cargo_nome?: string } = {}) {
  const supabase = adminClient();
  let query = supabase
    .from("vagas_detalhada")
    .select("id, numero, situacao, cargo_nome, gestor_nome, recrutador_nome")
    .order("numero", { ascending: false })
    .limit(1);
  if (filtro.cargo_nome) query = query.eq("cargo_nome", filtro.cargo_nome);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Nenhuma vaga encontrada com o filtro informado");
  return data as {
    id: string;
    numero: number;
    situacao: NonNullable<typeof data.situacao>;
    cargo_nome: string;
    gestor_nome: string | null;
    recrutador_nome: string | null;
  };
}
