"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { vagaFormSchema, type VagaFormValues } from "@/lib/validators/vaga";
import { emptyToNull, notificarGestorVagaFechada, obterUsuarioEPapel } from "./helpers";

export async function criarVaga(values: VagaFormValues) {
  const parsed = vagaFormSchema.safeParse(values);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const data = parsed.data;

  const supabase = await createClient();
  const usuarioAtual = await obterUsuarioEPapel(supabase);

  // RH abre a vaga só para disparar o processo de recrutamento; ela não é dele,
  // então fica sem recrutador_id para o primeiro recrutador que abrir assumir
  // (mesmo fluxo de auto-assunção usado em atualizarVaga).
  const recrutadorId =
    usuarioAtual?.papel === "coordenador_rh" ? null : usuarioAtual?.colaboradorId ?? null;

  const { error } = await supabase.from("vagas").insert({
    unidade_id: data.unidade_id,
    cargo_id: data.cargo_id,
    setor_id: data.setor_id,
    horario_trabalho_id: emptyToNull(data.horario_trabalho_id),
    gestor_id: emptyToNull(data.gestor_id),
    motivo: data.motivo,
    colaborador_substituido: emptyToNull(data.colaborador_substituido),
    justificativa: emptyToNull(data.justificativa),
    data_abertura: data.data_abertura,
    sla_dias: data.sla_dias,
    numero_senior: emptyToNull(data.numero_senior),
    candidato_aprovado: emptyToNull(data.candidato_aprovado),
    data_fechamento: emptyToNull(data.data_fechamento),
    data_admissao: emptyToNull(data.data_admissao),
    observacoes: emptyToNull(data.observacoes),
    recrutador_id: recrutadorId,
    situacao: "em_aberto",
  });

  if (error) {
    console.error("criarVaga: falha ao inserir vaga", error);
    return { error: error.message };
  }

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function atualizarVaga(id: string, values: VagaFormValues) {
  const parsed = vagaFormSchema.safeParse(values);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const data = parsed.data;

  const supabase = await createClient();

  const situacao = data.data_fechamento ? "fechado" : undefined;

  const { data: vagaAnterior } = await supabase
    .from("vagas")
    .select(
      "situacao, gestor_id, numero, recrutador_id, origem_solicitacao, unidade_id, cargo_id, setor_id, motivo, colaborador_substituido, cargos(nome)"
    )
    .eq("id", id)
    .single();

  const usuarioAtual = await obterUsuarioEPapel(supabase);
  const deveAutoAssumir =
    usuarioAtual?.papel === "recrutador" &&
    !!usuarioAtual.colaboradorId &&
    vagaAnterior?.situacao === "em_aberto" &&
    vagaAnterior?.recrutador_id == null;

  // Vagas nascidas de solicitação de gestor já tiveram unidade/cargo/setor/motivo/
  // gestor/colaborador substituído aprovados pelo gerente — o recrutador não pode
  // alterá-los por aqui (o form já desabilita esses campos; isto cobre tentativa
  // via payload manipulado).
  const camposProtegidos = vagaAnterior?.origem_solicitacao
    ? {
        unidade_id: vagaAnterior.unidade_id,
        cargo_id: vagaAnterior.cargo_id,
        setor_id: vagaAnterior.setor_id,
        motivo: vagaAnterior.motivo,
        gestor_id: vagaAnterior.gestor_id,
        colaborador_substituido: vagaAnterior.colaborador_substituido,
      }
    : {
        unidade_id: data.unidade_id,
        cargo_id: data.cargo_id,
        setor_id: data.setor_id,
        motivo: data.motivo,
        gestor_id: emptyToNull(data.gestor_id),
        colaborador_substituido: emptyToNull(data.colaborador_substituido),
      };

  const { data: vagaAtualizada, error } = await supabase
    .from("vagas")
    .update({
      ...camposProtegidos,
      horario_trabalho_id: emptyToNull(data.horario_trabalho_id),
      justificativa: emptyToNull(data.justificativa),
      data_abertura: data.data_abertura,
      sla_dias: data.sla_dias,
      numero_senior: emptyToNull(data.numero_senior),
      candidato_aprovado: emptyToNull(data.candidato_aprovado),
      data_fechamento: emptyToNull(data.data_fechamento),
      data_admissao: emptyToNull(data.data_admissao),
      observacoes: emptyToNull(data.observacoes),
      ...(situacao ? { situacao } : {}),
      ...(deveAutoAssumir ? { recrutador_id: usuarioAtual.colaboradorId } : {}),
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("atualizarVaga: falha ao atualizar vaga", error);
    return { error: error.message };
  }

  if (!vagaAtualizada) {
    console.error("atualizarVaga: update não afetou nenhuma linha (bloqueio de RLS?)", { id });
    return { error: "Não foi possível salvar a vaga: sem permissão para alterá-la." };
  }

  if (situacao === "fechado" && vagaAnterior?.situacao !== "fechado" && vagaAnterior?.gestor_id) {
    await notificarGestorVagaFechada(
      supabase,
      vagaAnterior,
      id,
      emptyToNull(data.candidato_aprovado)
    );
  }

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}
