"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { unidadeFormSchema } from "@/lib/validators/unidade";

export async function criarUnidade(nome: string, codigo: string) {
  const parsed = unidadeFormSchema.safeParse({ nome, codigo });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("unidades")
    .insert({ nome: parsed.data.nome, codigo: parsed.data.codigo.trim() || null });
  if (error) {
    console.error("criarUnidade: falha ao inserir unidade", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("unidades");
  return { error: null };
}

export async function atualizarUnidade(id: string, nome: string, codigo: string) {
  const parsed = unidadeFormSchema.safeParse({ nome, codigo });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("unidades")
    .update({ nome: parsed.data.nome, codigo: parsed.data.codigo.trim() || null })
    .eq("id", id);
  if (error) {
    console.error("atualizarUnidade: falha ao atualizar unidade", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("unidades");
  return { error: null };
}

export async function alternarAtivoUnidade(id: string, ativo: boolean) {
  const supabase = await createClient();
  const { error } = await supabase.from("unidades").update({ ativo }).eq("id", id);
  if (error) {
    console.error("alternarAtivoUnidade: falha ao atualizar unidade", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("unidades");
  return { error: null };
}

export async function excluirUnidade(id: string) {
  const supabase = await createClient();

  const { count: colaboradoresVinculados } = await supabase
    .from("colaboradores")
    .select("id", { count: "exact", head: true })
    .eq("unidade_id", id);
  if ((colaboradoresVinculados ?? 0) > 0) {
    return { error: "Não é possível excluir: esta unidade está vinculada a colaboradores." };
  }

  const { count: vagasVinculadas } = await supabase
    .from("vagas")
    .select("id", { count: "exact", head: true })
    .eq("unidade_id", id);
  if ((vagasVinculadas ?? 0) > 0) {
    return { error: "Não é possível excluir: esta unidade está em uso por vagas." };
  }

  const { error } = await supabase.from("unidades").delete().eq("id", id);
  if (error) {
    console.error("excluirUnidade: falha ao excluir unidade", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("unidades");
  return { error: null };
}
