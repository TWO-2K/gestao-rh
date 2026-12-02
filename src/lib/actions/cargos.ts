"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  setorFormSchema,
  horarioTrabalhoFormSchema,
  cargoFormSchema,
} from "@/lib/validators/cargo";

export async function criarSetor(nome: string) {
  const parsed = setorFormSchema.safeParse({ nome });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("setores").insert({ nome: parsed.data.nome });
  if (error) {
    console.error("criarSetor: falha ao inserir setor", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("setores");
  return { error: null };
}

export async function atualizarSetor(id: string, nome: string) {
  const parsed = setorFormSchema.safeParse({ nome });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("setores")
    .update({ nome: parsed.data.nome })
    .eq("id", id);
  if (error) {
    console.error("atualizarSetor: falha ao atualizar setor", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("setores");
  return { error: null };
}

export async function excluirSetor(id: string) {
  const supabase = await createClient();

  const { count: cargosVinculados } = await supabase
    .from("cargo_setor")
    .select("cargo_id", { count: "exact", head: true })
    .eq("setor_id", id);
  if ((cargosVinculados ?? 0) > 0) {
    return {
      error: "Não é possível excluir: este setor está vinculado a cargos. Remova o vínculo em Cargos antes de excluir.",
    };
  }

  const { count: vagasVinculadas } = await supabase
    .from("vagas")
    .select("id", { count: "exact", head: true })
    .eq("setor_id", id);
  if ((vagasVinculadas ?? 0) > 0) {
    return { error: "Não é possível excluir: este setor está em uso por vagas." };
  }

  const { error } = await supabase.from("setores").delete().eq("id", id);
  if (error) {
    console.error("excluirSetor: falha ao excluir setor", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("setores");
  return { error: null };
}

export async function criarHorarioTrabalho(nome: string) {
  const parsed = horarioTrabalhoFormSchema.safeParse({ nome });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("horarios_trabalho").insert({ nome: parsed.data.nome });
  if (error) {
    console.error("criarHorarioTrabalho: falha ao inserir horário", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("horarios-trabalho");
  return { error: null };
}

export async function atualizarHorarioTrabalho(id: string, nome: string) {
  const parsed = horarioTrabalhoFormSchema.safeParse({ nome });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase
    .from("horarios_trabalho")
    .update({ nome: parsed.data.nome })
    .eq("id", id);
  if (error) {
    console.error("atualizarHorarioTrabalho: falha ao atualizar horário", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("horarios-trabalho");
  return { error: null };
}

export async function excluirHorarioTrabalho(id: string) {
  const supabase = await createClient();

  const { count: vagasVinculadas } = await supabase
    .from("vagas")
    .select("id", { count: "exact", head: true })
    .eq("horario_trabalho_id", id);
  if ((vagasVinculadas ?? 0) > 0) {
    return { error: "Não é possível excluir: este horário está em uso por vagas." };
  }

  const { error } = await supabase.from("horarios_trabalho").delete().eq("id", id);
  if (error) {
    console.error("excluirHorarioTrabalho: falha ao excluir horário", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("horarios-trabalho");
  return { error: null };
}

export async function criarCargo(nome: string, setorIds: string[]) {
  const parsed = cargoFormSchema.safeParse({ nome, setorIds });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data: cargo, error } = await supabase
    .from("cargos")
    .insert({ nome: parsed.data.nome })
    .select("id")
    .single();
  if (error) {
    console.error("criarCargo: falha ao inserir cargo", error);
    return { error: error.message };
  }

  const { error: vinculoError } = await supabase
    .from("cargo_setor")
    .insert(parsed.data.setorIds.map((setorId) => ({ cargo_id: cargo.id, setor_id: setorId })));
  if (vinculoError) {
    console.error("criarCargo: falha ao vincular setores", vinculoError);
    return { error: vinculoError.message };
  }

  revalidatePath("/cadastros");
  updateTag("cargos");
  return { error: null };
}

export async function excluirCargo(id: string) {
  const supabase = await createClient();

  const { count: setoresVinculados } = await supabase
    .from("cargo_setor")
    .select("setor_id", { count: "exact", head: true })
    .eq("cargo_id", id);
  if ((setoresVinculados ?? 0) > 0) {
    return {
      error: "Não é possível excluir: este cargo está vinculado a setores. Remova o vínculo antes de excluir.",
    };
  }

  const { count: vagasVinculadas } = await supabase
    .from("vagas")
    .select("id", { count: "exact", head: true })
    .eq("cargo_id", id);
  if ((vagasVinculadas ?? 0) > 0) {
    return { error: "Não é possível excluir: este cargo está em uso por vagas." };
  }

  const { error } = await supabase.from("cargos").delete().eq("id", id);
  if (error) {
    console.error("excluirCargo: falha ao excluir cargo", error);
    return { error: error.message };
  }
  revalidatePath("/cadastros");
  updateTag("cargos");
  return { error: null };
}

export async function atualizarCargo(id: string, nome: string, setorIds: string[]) {
  const parsed = cargoFormSchema.safeParse({ nome, setorIds });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();

  const { error } = await supabase
    .from("cargos")
    .update({ nome: parsed.data.nome })
    .eq("id", id);
  if (error) {
    console.error("atualizarCargo: falha ao atualizar cargo", error);
    return { error: error.message };
  }

  const { error: deleteError } = await supabase
    .from("cargo_setor")
    .delete()
    .eq("cargo_id", id);
  if (deleteError) {
    console.error("atualizarCargo: falha ao remover vínculos antigos", deleteError);
    return { error: deleteError.message };
  }

  const { error: vinculoError } = await supabase
    .from("cargo_setor")
    .insert(parsed.data.setorIds.map((setorId) => ({ cargo_id: id, setor_id: setorId })));
  if (vinculoError) {
    console.error("atualizarCargo: falha ao vincular setores", vinculoError);
    return { error: vinculoError.message };
  }

  revalidatePath("/cadastros");
  updateTag("cargos");
  return { error: null };
}
