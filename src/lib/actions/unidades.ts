"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function criarUnidade(nome: string, codigo: string) {
  if (!nome.trim()) return { error: "Informe o nome da unidade" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("unidades")
    .insert({ nome: nome.trim(), codigo: codigo.trim() || null });
  if (error) {
    console.error("criarUnidade: falha ao inserir unidade", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("unidades");
  return { error: null };
}

export async function atualizarUnidade(id: string, nome: string, codigo: string) {
  if (!nome.trim()) return { error: "Informe o nome da unidade" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("unidades")
    .update({ nome: nome.trim(), codigo: codigo.trim() || null })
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
  const { error } = await supabase.from("unidades").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      console.error("excluirUnidade: violação de FK", error);
      return {
        error: "Não é possível excluir: esta unidade está em uso por vagas ou funcionários.",
      };
    }
    console.error("excluirUnidade: falha ao excluir unidade", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("unidades");
  return { error: null };
}
