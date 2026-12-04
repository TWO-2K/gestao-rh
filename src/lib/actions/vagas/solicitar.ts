"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { enviarPush } from "@/lib/push";
import { solicitarVagaSchema, type SolicitarVagaValues } from "@/lib/validators/vaga";
import { emptyToNull, notificarComLog } from "./helpers";

function motivoParaLabel(motivo: string) {
  return motivo === "aumento_de_quadro" ? "aumento de quadro" : "substituição";
}

async function notificarGerentesDaUnidade(
  supabase: Awaited<ReturnType<typeof createClient>>,
  params: { unidadeId: string; vagaId: string; titulo: string; mensagem: string }
) {
  // RLS de profiles só permite ler o próprio perfil ou ser admin; o gestor
  // que solicita/edita a vaga não tem acesso aos perfis dos gerentes via o
  // client comum, por isso usa o client admin só para esta busca (mesmo
  // padrão de notificarGestorVagaFechada).
  const admin = createAdminClient();
  const { data: gerentes } = await admin
    .from("profile_unidades")
    .select("profiles(id, papel)")
    .eq("unidade_id", params.unidadeId);

  const gerenteIds = (gerentes ?? [])
    .map((g) => g.profiles)
    .filter((p) => !!p && p.papel === "gerente")
    .map((p) => p!.id);

  for (const gerenteId of gerenteIds) {
    await notificarComLog("notificar gerente de vaga pendente", () =>
      supabase.rpc("fn_criar_notificacao", {
        p_destinatario_id: gerenteId,
        p_tipo: "vaga_pendente_gerente",
        p_titulo: params.titulo,
        p_mensagem: params.mensagem,
        p_vaga_id: params.vagaId,
      })
    );
    await notificarComLog("enviar push de vaga pendente ao gerente", () =>
      enviarPush(gerenteId, {
        titulo: params.titulo,
        mensagem: params.mensagem,
        url: `/aprovacoes?vaga=${params.vagaId}`,
      })
    );
  }
}

export async function solicitarVaga(values: SolicitarVagaValues) {
  const parsed = solicitarVagaSchema.safeParse(values);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const data = parsed.data;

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
    .select("unidade_id")
    .eq("id", profile.colaborador_id)
    .single();
  if (!colaborador?.unidade_id) {
    return { error: "Seu cadastro de colaborador não tem unidade definida. Fale com o RH." };
  }

  const { data: profileUnidades } = await supabase
    .from("profile_unidades")
    .select("unidade_id")
    .eq("profile_id", user.id);
  const unidadesPermitidas = new Set([
    colaborador.unidade_id,
    ...(profileUnidades ?? []).map((pu) => pu.unidade_id),
  ]);

  const unidadeId = data.unidade_id || colaborador.unidade_id;
  if (!unidadesPermitidas.has(unidadeId)) {
    return { error: "Você não tem acesso a esta unidade." };
  }

  const situacao = "pendente_gerente";

  const { data: novaVaga, error } = await supabase
    .from("vagas")
    .insert({
      unidade_id: unidadeId,
      cargo_id: data.cargo_id,
      setor_id: data.setor_id,
      motivo: data.motivo,
      colaborador_substituido: emptyToNull(data.colaborador_substituido),
      horario_trabalho_id: emptyToNull(data.horario_trabalho_id),
      justificativa: emptyToNull(data.justificativa),
      gestor_id: profile.colaborador_id,
      data_abertura: new Date().toISOString().slice(0, 10),
      sla_dias: 20,
      situacao,
      origem_solicitacao: true,
    })
    .select("id, numero, cargos(nome)")
    .single();

  if (error) {
    console.error("solicitarVaga: falha ao inserir vaga", error);
    return { error: error.message };
  }

  if (novaVaga) {
    after(async () => {
      const cargoNome = novaVaga.cargos?.nome ?? "vaga";
      const titulo = "Nova solicitação aguardando sua aprovação";
      const mensagem = `Solicitação de ${motivoParaLabel(data.motivo)} para ${cargoNome} (nº ${novaVaga.numero}) aguarda aprovação do gerente da unidade.`;

      await notificarGerentesDaUnidade(supabase, {
        unidadeId,
        vagaId: novaVaga.id,
        titulo,
        mensagem,
      });
    });
  }

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function atualizarMinhaSolicitacao(id: string, values: SolicitarVagaValues) {
  const parsed = solicitarVagaSchema.safeParse(values);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const data = parsed.data;

  const supabase = await createClient();

  const { data: vagaAnterior } = await supabase
    .from("vagas")
    .select("unidade_id, numero, situacao")
    .eq("id", id)
    .single();

  const { data: atualizada, error } = await supabase
    .from("vagas")
    .update({
      cargo_id: data.cargo_id,
      setor_id: data.setor_id,
      motivo: data.motivo,
      colaborador_substituido: emptyToNull(data.colaborador_substituido),
      horario_trabalho_id: emptyToNull(data.horario_trabalho_id),
      justificativa: emptyToNull(data.justificativa),
    })
    .eq("id", id)
    .select("id, numero, cargos(nome)")
    .maybeSingle();

  if (error) {
    console.error("atualizarMinhaSolicitacao: falha ao atualizar vaga", error);
    return { error: error.message };
  }
  if (!atualizada) {
    return {
      error: "Esta solicitação não pode mais ser editada (já está sendo tratada pelo RH).",
    };
  }

  if (vagaAnterior?.situacao === "pendente_gerente" && vagaAnterior.unidade_id) {
    after(async () => {
      const cargoNome = atualizada.cargos?.nome ?? "vaga";
      const titulo = "Solicitação atualizada pelo gestor";
      const mensagem = `Solicitação de ${motivoParaLabel(data.motivo)} para ${cargoNome} (nº ${atualizada.numero}) foi atualizada e ainda aguarda sua aprovação.`;

      await notificarGerentesDaUnidade(supabase, {
        unidadeId: vagaAnterior.unidade_id,
        vagaId: id,
        titulo,
        mensagem,
      });
    });
  }

  revalidatePath("/vagas");
  return { error: null };
}
