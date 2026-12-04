"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PapelUsuario } from "@/types/database";
import {
  criarUsuarioFormSchema,
  atualizarUsuarioFormSchema,
  redefinirSenhaFormSchema,
} from "@/lib/validators/usuario";

// Estas actions usam o client de serviço (bypassa RLS), então a checagem de
// papel precisa ficar aqui: diretoria só visualiza usuários, não cria/edita.
async function exigirAdmin() {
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

  if (profile?.papel !== "admin") {
    return { error: "Sem permissão" } as const;
  }
  return { error: null, papel: profile.papel } as const;
}

export async function criarUsuario(input: {
  colaboradorId: string;
  email: string;
  senha: string;
  papel: PapelUsuario;
  unidadeIds: string[];
}) {
  const guard = await exigirAdmin();
  if (guard.error) return guard;

  const parsed = criarUsuarioFormSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const email = parsed.data.email.trim().toLowerCase();

  const admin = createAdminClient();

  const { data: colaborador, error: errColaborador } = await admin
    .from("colaboradores")
    .select("id, nome, email")
    .eq("id", parsed.data.colaboradorId)
    .single();
  if (errColaborador || !colaborador) {
    if (errColaborador) console.error("criarUsuario: falha ao buscar colaborador", errColaborador);
    return { error: "Colaborador não encontrado" };
  }

  const { data: jaPromovido } = await admin
    .from("profiles")
    .select("id")
    .eq("colaborador_id", parsed.data.colaboradorId)
    .maybeSingle();
  if (jaPromovido) return { error: "Este colaborador já tem um usuário do sistema" };

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: parsed.data.senha,
    email_confirm: true,
    user_metadata: { nome: colaborador.nome, papel: parsed.data.papel },
  });
  if (error) {
    console.error("criarUsuario: falha ao criar usuário de autenticação", error);
    return { error: error.message };
  }

  const { error: errProfile } = await admin
    .from("profiles")
    .update({ papel: parsed.data.papel, colaborador_id: colaborador.id })
    .eq("id", data.user.id);
  if (errProfile) {
    console.error("criarUsuario: falha ao atualizar profile", errProfile);
    if (errProfile.code === "23505") {
      return { error: "Este colaborador já tem um usuário do sistema" };
    }
    return { error: errProfile.message };
  }

  if (parsed.data.unidadeIds.length > 0) {
    const rows = parsed.data.unidadeIds.map((unidade_id) => ({ profile_id: data.user.id, unidade_id }));
    await admin.from("profile_unidades").upsert(rows, { onConflict: "profile_id,unidade_id" });
  }

  if (colaborador.email !== email) {
    await admin.from("colaboradores").update({ email }).eq("id", colaborador.id);
  }

  revalidatePath("/usuarios");
  revalidatePath("/cadastros");
  updateTag("recrutadores");
  updateTag("profiles");
  return { error: null };
}

export async function atualizarUsuario(input: {
  id: string;
  papel: PapelUsuario;
  unidadeIds: string[];
}) {
  const guard = await exigirAdmin();
  if (guard.error) return guard;

  const parsed = atualizarUsuarioFormSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const admin = createAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({ papel: parsed.data.papel })
    .eq("id", parsed.data.id);
  if (error) {
    console.error("atualizarUsuario: falha ao atualizar profile", error);
    return { error: error.message };
  }

  await admin.from("profile_unidades").delete().eq("profile_id", parsed.data.id);
  if (parsed.data.unidadeIds.length > 0) {
    const rows = parsed.data.unidadeIds.map((unidade_id) => ({ profile_id: parsed.data.id, unidade_id }));
    const { error: errUnidades } = await admin.from("profile_unidades").insert(rows);
    if (errUnidades) {
      console.error("atualizarUsuario: falha ao vincular unidades", errUnidades);
      return { error: errUnidades.message };
    }
  }

  revalidatePath("/usuarios");
  updateTag("recrutadores");
  updateTag("profiles");
  return { error: null };
}

export async function redefinirSenhaUsuario(id: string, novaSenha: string) {
  const guard = await exigirAdmin();
  if (guard.error) return guard;
  const parsed = redefinirSenhaFormSchema.safeParse({ novaSenha });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, {
    password: parsed.data.novaSenha,
  });
  if (error) {
    console.error("redefinirSenhaUsuario: falha ao atualizar senha", error);
    return { error: error.message };
  }

  revalidatePath("/usuarios");
  return { error: null };
}

export async function alternarBloqueioUsuario(id: string, bloquear: boolean) {
  const guard = await exigirAdmin();
  if (guard.error) return guard;

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, {
    ban_duration: bloquear ? "876000h" : "none",
  });
  if (error) {
    console.error("alternarBloqueioUsuario: falha ao atualizar bloqueio", error);
    return { error: error.message };
  }

  revalidatePath("/usuarios");
  return { error: null };
}
