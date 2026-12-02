"use server";

import { createClient } from "@/lib/supabase/server";

const ASSINATURA_BUCKET = "assinaturas";
const ASSINATURA_URL_TTL_SEGUNDOS = 60 * 60;
const MAX_ASSINATURA_BYTES = 512 * 1024;

export async function obterMeuPerfil() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("papel, colaborador_id")
    .eq("id", user.id)
    .single();
  if (!profile) return null;

  let nome = user.email ?? "";
  let assinaturaUrl: string | null = null;
  if (profile.colaborador_id) {
    const { data: colaborador } = await supabase
      .from("colaboradores")
      .select("nome, assinatura_path")
      .eq("id", profile.colaborador_id)
      .single();
    if (colaborador?.nome) nome = colaborador.nome;
    if (colaborador?.assinatura_path) {
      const { data } = await supabase.storage
        .from(ASSINATURA_BUCKET)
        .createSignedUrl(colaborador.assinatura_path, ASSINATURA_URL_TTL_SEGUNDOS);
      assinaturaUrl = data?.signedUrl ?? null;
    }
  }

  return {
    nome,
    email: user.email ?? "",
    papel: profile.papel as string,
    assinaturaUrl,
  };
}

export async function definirMinhaAssinatura(formData: FormData) {
  const file = formData.get("assinatura");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Nenhuma assinatura foi desenhada." };
  }
  if (file.type !== "image/png") {
    return { error: "Formato inválido. A assinatura deve ser enviada em PNG." };
  }
  if (file.size > MAX_ASSINATURA_BYTES) {
    return { error: "A assinatura deve ter no máximo 512 KB." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("colaborador_id")
    .eq("id", user.id)
    .single();
  if (!profile?.colaborador_id) {
    return { error: "Sua conta não está vinculada a um colaborador. Fale com o RH." };
  }

  const { data: colaborador } = await supabase
    .from("colaboradores")
    .select("assinatura_path")
    .eq("id", profile.colaborador_id)
    .single();
  const caminhoAnterior = colaborador?.assinatura_path ?? null;

  const caminho = `colaboradores/${profile.colaborador_id}/${Date.now()}.png`;
  const { error: uploadError } = await supabase.storage
    .from(ASSINATURA_BUCKET)
    .upload(caminho, file, { contentType: "image/png", upsert: false });
  if (uploadError) {
    console.error("definirMinhaAssinatura: falha ao enviar imagem", uploadError);
    return { error: uploadError.message };
  }

  const { error: rpcError } = await supabase.rpc("fn_definir_minha_assinatura", {
    p_path: caminho,
  });
  if (rpcError) {
    console.error("definirMinhaAssinatura: falha ao salvar assinatura", rpcError);
    await supabase.storage.from(ASSINATURA_BUCKET).remove([caminho]);
    return { error: rpcError.message };
  }

  if (caminhoAnterior && caminhoAnterior !== caminho) {
    await supabase.storage.from(ASSINATURA_BUCKET).remove([caminhoAnterior]);
  }

  return { error: null };
}

export async function removerMinhaAssinatura() {
  const supabase = await createClient();
  const { data: caminhoAnterior, error } = await supabase.rpc("fn_remover_minha_assinatura");
  if (error) {
    console.error("removerMinhaAssinatura: falha ao remover assinatura", error);
    return { error: error.message };
  }

  if (caminhoAnterior) {
    await supabase.storage.from(ASSINATURA_BUCKET).remove([caminhoAnterior]);
  }

  return { error: null };
}
