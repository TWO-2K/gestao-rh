"use server";

import { createClient } from "@/lib/supabase/server";

export async function getHistoricoVaga(vagaId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("historico_status")
    .select(
      "id, situacao_anterior, situacao_nova, tipo_evento, alterado_em, observacao, profiles(colaboradores(nome))"
    )
    .eq("vaga_id", vagaId)
    .order("alterado_em", { ascending: false });

  if (error) {
    console.error("getHistoricoVaga: falha ao buscar histórico", error);
    return { error: error.message, data: null };
  }
  return { error: null, data };
}
