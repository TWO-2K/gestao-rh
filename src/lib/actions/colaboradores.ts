"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { colaboradorFormSchema } from "@/lib/validators/colaborador";

export async function criarColaborador(
  nome: string,
  unidadeId: string,
  email: string,
  ehGestor: boolean
) {
  const parsed = colaboradorFormSchema.safeParse({ nome, unidadeId, email, ehGestor });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("colaboradores").insert({
    nome: parsed.data.nome,
    unidade_id: parsed.data.unidadeId || null,
    email: parsed.data.email.trim().toLowerCase() || null,
    eh_gestor: parsed.data.ehGestor,
  });
  if (error) {
    console.error("criarColaborador: falha ao inserir colaborador", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("colaboradores");
  return { error: null };
}

export async function atualizarColaborador(
  id: string,
  nome: string,
  unidadeId: string,
  email: string,
  ehGestor: boolean
) {
  const parsed = colaboradorFormSchema.safeParse({ nome, unidadeId, email, ehGestor });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const emailNormalizado = parsed.data.email.trim().toLowerCase() || null;
  const supabase = await createClient();
  const { error } = await supabase
    .from("colaboradores")
    .update({
      nome: parsed.data.nome,
      unidade_id: parsed.data.unidadeId || null,
      email: emailNormalizado,
      eh_gestor: parsed.data.ehGestor,
    })
    .eq("id", id);
  if (error) {
    console.error("atualizarColaborador: falha ao atualizar colaborador", error);
    return { error: error.message };
  }

  // Se este colaborador já tem um usuário do sistema vinculado (profiles.colaborador_id),
  // o e-mail de login (auth.users) precisa acompanhar o e-mail do colaborador — senão o
  // usuário continua logando com o e-mail antigo mesmo após a edição em Cadastros.
  if (emailNormalizado) {
    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("id")
      .eq("colaborador_id", id)
      .maybeSingle();
    if (profile) {
      const { error: errAuth } = await admin.auth.admin.updateUserById(profile.id, {
        email: emailNormalizado,
        email_confirm: true,
      });
      if (errAuth) {
        console.error("atualizarColaborador: falha ao atualizar e-mail de login", errAuth);
        return { error: `Colaborador salvo, mas o e-mail de login não foi atualizado: ${errAuth.message}` };
      }
      updateTag("profiles");
    }
  }

  revalidatePath("/cadastros");
  revalidatePath("/usuarios");
  updateTag("colaboradores");
  return { error: null };
}

export async function alternarAtivoColaborador(id: string, ativo: boolean) {
  const supabase = await createClient();
  const { error } = await supabase.from("colaboradores").update({ ativo }).eq("id", id);
  if (error) {
    console.error("alternarAtivoColaborador: falha ao atualizar colaborador", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  revalidatePath("/usuarios");
  updateTag("colaboradores");
  return { error: null };
}
