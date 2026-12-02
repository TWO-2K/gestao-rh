"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { exigirRecrutador } from "./helpers";

export async function assumirVaga(id: string) {
  const guard = await exigirRecrutador();
  if (guard.error) return guard;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" };

  const { data, error } = await supabase
    .from("vagas")
    .update({ recrutador_id: user.id })
    .eq("id", id)
    .is("recrutador_id", null)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("assumirVaga: falha ao atualizar vaga", error);
    return { error: error.message };
  }
  if (!data) {
    return { error: "Esta vaga já foi assumida por outro(a) recrutador(a)." };
  }

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function liberarVaga(id: string) {
  const guard = await exigirRecrutador();
  if (guard.error) return guard;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" };

  const { data, error } = await supabase
    .from("vagas")
    .update({ recrutador_id: null })
    .eq("id", id)
    .eq("recrutador_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("liberarVaga: falha ao atualizar vaga", error);
    return { error: error.message };
  }
  if (!data) {
    return { error: "Você não pode liberar uma vaga que não assumiu." };
  }

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}
