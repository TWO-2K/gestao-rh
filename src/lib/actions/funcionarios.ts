"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { funcionarioFormSchema } from "@/lib/validators/funcionario";

export async function criarFuncionario(
  nome: string,
  unidadeId: string,
  email: string,
  ehGestor: boolean
) {
  const parsed = funcionarioFormSchema.safeParse({ nome, unidadeId, email, ehGestor });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("funcionarios").insert({
    nome: parsed.data.nome,
    unidade_id: parsed.data.unidadeId || null,
    email: parsed.data.email.trim().toLowerCase() || null,
    eh_gestor: parsed.data.ehGestor,
  });
  if (error) {
    console.error("criarFuncionario: falha ao inserir funcionário", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("funcionarios");
  return { error: null };
}

export async function atualizarFuncionario(
  id: string,
  nome: string,
  unidadeId: string,
  email: string,
  ehGestor: boolean
) {
  const parsed = funcionarioFormSchema.safeParse({ nome, unidadeId, email, ehGestor });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const emailNormalizado = parsed.data.email.trim().toLowerCase() || null;
  const supabase = await createClient();
  const { error } = await supabase
    .from("funcionarios")
    .update({
      nome: parsed.data.nome,
      unidade_id: parsed.data.unidadeId || null,
      email: emailNormalizado,
      eh_gestor: parsed.data.ehGestor,
    })
    .eq("id", id);
  if (error) {
    console.error("atualizarFuncionario: falha ao atualizar funcionário", error);
    return { error: error.message };
  }

  // Se este funcionário já tem um usuário do sistema vinculado (profiles.funcionario_id),
  // o e-mail de login (auth.users) precisa acompanhar o e-mail do funcionário — senão o
  // usuário continua logando com o e-mail antigo mesmo após a edição em Cadastros.
  if (emailNormalizado) {
    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("id")
      .eq("funcionario_id", id)
      .maybeSingle();
    if (profile) {
      const { error: errAuth } = await admin.auth.admin.updateUserById(profile.id, {
        email: emailNormalizado,
        email_confirm: true,
      });
      if (errAuth) {
        console.error("atualizarFuncionario: falha ao atualizar e-mail de login", errAuth);
        return { error: `Funcionário salvo, mas o e-mail de login não foi atualizado: ${errAuth.message}` };
      }
      updateTag("profiles");
    }
  }

  revalidatePath("/cadastros");
  revalidatePath("/usuarios");
  updateTag("funcionarios");
  return { error: null };
}

export async function alternarAtivoFuncionario(id: string, ativo: boolean) {
  const supabase = await createClient();
  const { error } = await supabase.from("funcionarios").update({ ativo }).eq("id", id);
  if (error) {
    console.error("alternarAtivoFuncionario: falha ao atualizar funcionário", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  revalidatePath("/usuarios");
  updateTag("funcionarios");
  return { error: null };
}
