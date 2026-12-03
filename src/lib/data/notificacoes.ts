import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { TIPO_NOTIFICACAO_LABEL, type TipoNotificacao } from "@/lib/constants";

export async function getConfigTiposNotificacao() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("notificacao_tipo_config").select("tipo, ativo");
  if (error) throw error;

  const ativoPorTipo = new Map(data?.map((row) => [row.tipo, row.ativo]));

  return (Object.keys(TIPO_NOTIFICACAO_LABEL) as TipoNotificacao[])
    .filter((tipo) => tipo !== "teste")
    .map((tipo) => ({
      tipo,
      label: TIPO_NOTIFICACAO_LABEL[tipo],
      ativo: ativoPorTipo.get(tipo) ?? true,
    }));
}

export const getMinhasNotificacoes = cache(async (filtro: { lida?: boolean } = {}, limit = 50) => {
  const supabase = await createClient();
  let query = supabase
    .from("notificacoes")
    .select("id, tipo, titulo, mensagem, vaga_id, lida, lida_em, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (filtro.lida !== undefined) query = query.eq("lida", filtro.lida);

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
});

export async function getPushEntregas(limit = 50) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("push_entregas")
    .select("id, destinatario_id, titulo, mensagem, status, total_subscriptions, sucesso_subscriptions, erro, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  if (!data || data.length === 0) return [];

  // RLS de profiles só permite ver o próprio perfil ou ser admin; o admin já
  // é admin, mas colaboradores(nome) exige o client admin para evitar outra
  // policy — mesmo padrão de getUsuariosComPushAtivo em lib/data/config.ts.
  const admin = createAdminClient();
  const { data: profiles } = await admin.from("profiles").select("id, colaboradores(nome)");
  const nomePorId = new Map(
    (profiles ?? []).map((p) => [p.id, (p.colaboradores as { nome: string } | null)?.nome ?? "—"])
  );

  return data.map((entrega) => ({
    ...entrega,
    destinatarioNome: nomePorId.get(entrega.destinatario_id) ?? "—",
  }));
}

export const getContagemNaoLidas = cache(async () => {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notificacoes")
    .select("id", { count: "exact", head: true })
    .eq("lida", false);

  if (error) throw error;
  return count ?? 0;
});
