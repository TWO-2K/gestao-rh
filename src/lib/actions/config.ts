"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const LOGO_BUCKET = "branding";
const MAX_LOGO_BYTES = 1024 * 1024;
const TIPOS_PERMITIDOS = ["image/png", "image/jpeg", "image/svg+xml", "image/webp"];

export async function definirLogo(formData: FormData) {
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Nenhuma imagem foi selecionada." };
  }
  if (!TIPOS_PERMITIDOS.includes(file.type)) {
    return { error: "Formato inválido. Envie PNG, JPG, SVG ou WEBP." };
  }
  if (file.size > MAX_LOGO_BYTES) {
    return { error: "A imagem deve ter no máximo 1 MB." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" };

  const { data: profile } = await supabase.from("profiles").select("papel").eq("id", user.id).single();
  if (profile?.papel !== "admin") {
    return { error: "Apenas administradores podem alterar o logo." };
  }

  const { data: atual } = await supabase.from("app_config").select("logo_path").eq("id", true).single();
  const caminhoAnterior = atual?.logo_path ?? null;

  const extensao = file.name.split(".").pop() || "png";
  const caminho = `logo-${Date.now()}.${extensao}`;
  const { error: uploadError } = await supabase.storage
    .from(LOGO_BUCKET)
    .upload(caminho, file, { contentType: file.type, upsert: false });
  if (uploadError) {
    console.error("definirLogo: falha ao enviar imagem", uploadError);
    return { error: uploadError.message };
  }

  const { error: updateError } = await supabase
    .from("app_config")
    .update({ logo_path: caminho, logo_atualizado_por: user.id, logo_atualizado_em: new Date().toISOString() })
    .eq("id", true);
  if (updateError) {
    console.error("definirLogo: falha ao atualizar configuração", updateError);
    await supabase.storage.from(LOGO_BUCKET).remove([caminho]);
    return { error: updateError.message };
  }

  if (caminhoAnterior && caminhoAnterior !== caminho) {
    await supabase.storage.from(LOGO_BUCKET).remove([caminhoAnterior]);
  }

  revalidatePath("/", "layout");
  return { error: null };
}

export async function removerLogo() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" };

  const { data: profile } = await supabase.from("profiles").select("papel").eq("id", user.id).single();
  if (profile?.papel !== "admin") {
    return { error: "Apenas administradores podem alterar o logo." };
  }

  const { data: atual } = await supabase.from("app_config").select("logo_path").eq("id", true).single();
  const caminhoAnterior = atual?.logo_path ?? null;
  if (!caminhoAnterior) {
    return { error: null };
  }

  const { error: updateError } = await supabase
    .from("app_config")
    .update({ logo_path: null, logo_atualizado_por: user.id, logo_atualizado_em: new Date().toISOString() })
    .eq("id", true);
  if (updateError) {
    console.error("removerLogo: falha ao atualizar configuração", updateError);
    return { error: updateError.message };
  }

  await supabase.storage.from(LOGO_BUCKET).remove([caminhoAnterior]);

  revalidatePath("/", "layout");
  return { error: null };
}
