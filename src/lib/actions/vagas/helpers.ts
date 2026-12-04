import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { enviarPush } from "@/lib/push";

export function emptyToNull(value: string | undefined) {
  return value && value.trim() !== "" ? value : null;
}

export async function notificarComLog(
  descricao: string,
  acao: () => PromiseLike<{ error: { message: string } | null } | void>
) {
  try {
    const resultado = await acao();
    if (resultado && "error" in resultado && resultado.error) {
      console.error(`vagas: falha ao ${descricao}`, resultado.error);
    }
  } catch (err) {
    console.error(`vagas: falha ao ${descricao}`, err);
  }
}

export async function notificarGestorVagaFechada(
  supabase: Awaited<ReturnType<typeof createClient>>,
  vagaAnterior: { gestor_id: string | null; numero: number; cargos: { nome: string } | null },
  vagaId: string,
  candidatoAprovado: string | null
) {
  if (!vagaAnterior.gestor_id) return;

  // RLS só permite ver o próprio perfil ou ser admin; quem fecha a vaga pode ser
  // o(a) recrutador(a), que não tem acesso ao perfil do(a) gestor(a) solicitante
  // via o client comum. Usa o client admin só para esta busca.
  const admin = createAdminClient();
  const { data: gestorProfile } = await admin
    .from("profiles")
    .select("id")
    .eq("colaborador_id", vagaAnterior.gestor_id)
    .maybeSingle();

  if (!gestorProfile) return;

  const cargoNome = vagaAnterior.cargos?.nome ?? "vaga";
  const titulo = "Vaga fechada com sucesso";
  const mensagem = `A vaga de ${cargoNome} (nº ${vagaAnterior.numero}) que você solicitou foi fechada${
    candidatoAprovado ? ` com a admissão de ${candidatoAprovado}` : ""
  }.`;
  await notificarComLog("notificar gestor de vaga fechada", () =>
    supabase.rpc("fn_criar_notificacao", {
      p_destinatario_id: gestorProfile.id,
      p_tipo: "vaga_fechada",
      p_titulo: titulo,
      p_mensagem: mensagem,
      p_vaga_id: vagaId,
    })
  );
  await notificarComLog("enviar push de vaga fechada", () =>
    enviarPush(gestorProfile.id, { titulo, mensagem, url: "/vagas" })
  );
}

export async function exigirAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" } as const;

  const { data: profile } = await supabase
    .from("profiles")
    .select("papel")
    .eq("id", user.id)
    .single();

  if (profile?.papel !== "admin" && profile?.papel !== "diretoria") {
    return { error: "Sem permissão" } as const;
  }
  return { error: null } as const;
}

export async function exigirCoordenadorRH() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" } as const;

  const { data: profile } = await supabase
    .from("profiles")
    .select("papel")
    .eq("id", user.id)
    .single();

  if (profile?.papel !== "coordenador_rh") {
    return { error: "Sem permissão" } as const;
  }
  return { error: null } as const;
}

export async function exigirGerenteDaUnidade(unidadeId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" } as const;

  const { data: profile } = await supabase
    .from("profiles")
    .select("papel")
    .eq("id", user.id)
    .single();
  if (profile?.papel !== "gerente") {
    return { error: "Sem permissão" } as const;
  }

  const { data: vinculo } = await supabase
    .from("profile_unidades")
    .select("profile_id")
    .eq("profile_id", user.id)
    .eq("unidade_id", unidadeId)
    .maybeSingle();
  if (!vinculo) {
    return { error: "Você não é gerente desta unidade" } as const;
  }
  return { error: null } as const;
}

export async function obterUsuarioEPapel(supabase: Awaited<ReturnType<typeof createClient>>) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("papel, colaborador_id")
    .eq("id", user.id)
    .single();

  return {
    userId: user.id,
    papel: profile?.papel ?? null,
    colaboradorId: profile?.colaborador_id ?? null,
  };
}

export async function exigirRecrutador() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" } as const;

  const { data: profile } = await supabase
    .from("profiles")
    .select("papel, colaborador_id")
    .eq("id", user.id)
    .single();

  if (profile?.papel !== "recrutador") {
    return { error: "Sem permissão" } as const;
  }
  if (!profile.colaborador_id) {
    return { error: "Seu usuário não está vinculado a um colaborador." } as const;
  }
  return { error: null, colaboradorId: profile.colaborador_id } as const;
}
