"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { enviarPush } from "@/lib/push";
import { notificarComLog, notificarGestorVagaFechada, obterUsuarioEPapel } from "./helpers";

export async function alterarSituacaoVaga(
  id: string,
  situacao: "em_aberto" | "fechado" | "cancelado",
  extra?: {
    motivo_suspensao?: string;
    data_cancelamento?: string;
    data_fechamento?: string;
    data_admissao?: string;
    candidato_aprovado?: string;
  }
) {
  if (situacao === "fechado" && (!extra?.data_admissao || !extra?.candidato_aprovado?.trim())) {
    return {
      error: "Informe a data de admissão e o(a) candidato(a) aprovado(a) para fechar a vaga",
    };
  }

  const supabase = await createClient();

  const { data: vagaAnterior } = await supabase
    .from("vagas")
    .select("situacao, gestor_id, numero, recrutador_id, cargos(nome)")
    .eq("id", id)
    .single();

  const usuarioAtual = await obterUsuarioEPapel(supabase);
  const deveAutoAssumir =
    usuarioAtual?.papel === "recrutador" &&
    !!usuarioAtual.colaboradorId &&
    vagaAnterior?.situacao === "em_aberto" &&
    vagaAnterior?.recrutador_id == null;

  const { error } = await supabase
    .from("vagas")
    .update({
      situacao,
      ...(deveAutoAssumir ? { recrutador_id: usuarioAtual.colaboradorId } : {}),
      ...(situacao === "cancelado"
        ? {
            data_cancelamento: extra?.data_cancelamento ?? new Date().toISOString().slice(0, 10),
            suspensa: false,
            motivo_suspensao: null,
          }
        : {}),
      ...(situacao === "fechado"
        ? {
            data_fechamento: extra?.data_fechamento || new Date().toISOString().slice(0, 10),
            data_admissao: extra?.data_admissao,
            candidato_aprovado: extra?.candidato_aprovado?.trim(),
          }
        : {}),
      ...(situacao === "em_aberto"
        ? {
            data_fechamento: null,
            data_admissao: null,
            candidato_aprovado: null,
            experiencia_1_status: "pendente",
            experiencia_2_status: "pendente",
          }
        : {}),
    })
    .eq("id", id);

  if (error) {
    console.error("alterarSituacaoVaga: falha ao atualizar situação da vaga", error);
    return { error: error.message };
  }

  if (situacao === "fechado" && vagaAnterior?.situacao !== "fechado" && vagaAnterior?.gestor_id) {
    await notificarGestorVagaFechada(
      supabase,
      vagaAnterior,
      id,
      extra?.candidato_aprovado?.trim() || null
    );
  }

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function cancelarVaga(id: string, motivo: string) {
  const supabase = await createClient();
  const { data: vaga, error: errVaga } = await supabase
    .from("vagas")
    .select("observacoes, gestor_id, numero, cargos(nome)")
    .eq("id", id)
    .single();
  if (errVaga) {
    console.error("cancelarVaga: falha ao buscar vaga", errVaga);
    return { error: errVaga.message };
  }

  const motivoTratado = motivo.trim();
  const cancelamento = `Cancelado: ${motivoTratado}`;
  const observacoes = vaga?.observacoes ? `${vaga.observacoes}\n${cancelamento}` : cancelamento;

  const { error } = await supabase
    .from("vagas")
    .update({
      situacao: "cancelado",
      observacoes,
      data_cancelamento: new Date().toISOString().slice(0, 10),
    })
    .eq("id", id);

  if (error) {
    console.error("cancelarVaga: falha ao atualizar vaga", error);
    return { error: error.message };
  }

  if (vaga?.gestor_id) {
    const admin = createAdminClient();
    const { data: gestorProfile } = await admin
      .from("profiles")
      .select("id")
      .eq("colaborador_id", vaga.gestor_id)
      .maybeSingle();

    if (gestorProfile) {
      const cargoNome = vaga.cargos?.nome ?? "vaga";
      const titulo = "Vaga cancelada";
      const mensagem = `A solicitação de ${cargoNome} (nº ${vaga.numero}) foi cancelada: ${motivoTratado}.`;
      await notificarComLog("notificar gestor de vaga cancelada", () =>
        supabase.rpc("fn_criar_notificacao", {
          p_destinatario_id: gestorProfile.id,
          p_tipo: "vaga_cancelada",
          p_titulo: titulo,
          p_mensagem: mensagem,
          p_vaga_id: id,
        })
      );
      await notificarComLog("enviar push de vaga cancelada", () =>
        enviarPush(gestorProfile.id, { titulo, mensagem, url: "/vagas" })
      );
    }
  }

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function atualizarStatusExperiencia(
  id: string,
  periodo: 1 | 2,
  status: "aprovado" | "reprovado"
) {
  const supabase = await createClient();
  const update =
    periodo === 1 ? { experiencia_1_status: status } : { experiencia_2_status: status };
  const { error } = await supabase.from("vagas").update(update).eq("id", id);

  if (error) {
    console.error("atualizarStatusExperiencia: falha ao atualizar vaga", error);
    return { error: error.message };
  }
  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function alterarSuspensaoVaga(
  id: string,
  suspensa: boolean,
  motivoSuspensao?: string
) {
  const supabase = await createClient();

  const { data: vagaAtual } = await supabase
    .from("vagas")
    .select("situacao, recrutador_id")
    .eq("id", id)
    .single();

  if (suspensa && (vagaAtual?.situacao === "cancelado" || vagaAtual?.situacao === "rejeitado")) {
    return { error: "Não é possível suspender uma vaga cancelada ou rejeitada" };
  }

  const usuarioAtual = await obterUsuarioEPapel(supabase);
  const deveAutoAssumir =
    suspensa &&
    usuarioAtual?.papel === "recrutador" &&
    !!usuarioAtual.colaboradorId &&
    vagaAtual?.situacao === "em_aberto" &&
    vagaAtual?.recrutador_id == null;

  const { error } = await supabase
    .from("vagas")
    .update({
      suspensa,
      motivo_suspensao: suspensa ? motivoSuspensao ?? null : null,
      ...(!suspensa && vagaAtual?.situacao === "em_aberto"
        ? { data_abertura: new Date().toISOString().slice(0, 10) }
        : {}),
      ...(deveAutoAssumir ? { recrutador_id: usuarioAtual.colaboradorId } : {}),
    })
    .eq("id", id);

  if (error) {
    console.error("alterarSuspensaoVaga: falha ao atualizar vaga", error);
    return { error: error.message };
  }
  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}
