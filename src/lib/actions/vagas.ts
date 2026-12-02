"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getVagasParaExportar, type VagasFiltro } from "@/lib/data/vagas";
import { enviarPush, enviarPushPorPapel } from "@/lib/push";
import {
  solicitarVagaSchema,
  vagaFormSchema,
  type SolicitarVagaValues,
  type VagaFormValues,
} from "@/lib/validators/vaga";

export async function buscarVagasParaExportar(filtro: VagasFiltro) {
  return getVagasParaExportar(filtro);
}

function emptyToNull(value: string | undefined) {
  return value && value.trim() !== "" ? value : null;
}

async function notificarComLog(
  descricao: string,
  acao: () => PromiseLike<{ error: { message: string } | null } | void>
) {
  try {
    const resultado = await acao();
    if (resultado && "error" in resultado && resultado.error) {
      console.error(`vagas: falha ao ${descricao}`, resultado.error);
    }
  } catch (err) {
    console.error(`vagas: falha ao ${descricao}`, err);
  }
}

async function notificarGestorVagaFechada(
  supabase: Awaited<ReturnType<typeof createClient>>,
  vagaAnterior: { gestor_id: string | null; numero: number; cargos: { nome: string } | null },
  vagaId: string,
  candidatoAprovado: string | null
) {
  if (!vagaAnterior.gestor_id) return;

  // RLS só permite ver o próprio perfil ou ser admin; quem fecha a vaga pode ser
  // o(a) recrutador(a), que não tem acesso ao perfil do(a) gestor(a) solicitante
  // via o client comum. Usa o client admin só para esta busca.
  const admin = createAdminClient();
  const { data: gestorProfile } = await admin
    .from("profiles")
    .select("id")
    .eq("funcionario_id", vagaAnterior.gestor_id)
    .maybeSingle();

  if (!gestorProfile) return;

  const cargoNome = vagaAnterior.cargos?.nome ?? "vaga";
  const titulo = "Vaga fechada com sucesso";
  const mensagem = `A vaga de ${cargoNome} (nº ${vagaAnterior.numero}) que você solicitou foi fechada${
    candidatoAprovado ? ` com a admissão de ${candidatoAprovado}` : ""
  }.`;
  await notificarComLog("notificar gestor de vaga fechada", () =>
    supabase.rpc("fn_criar_notificacao", {
      p_destinatario_id: gestorProfile.id,
      p_tipo: "vaga_fechada",
      p_titulo: titulo,
      p_mensagem: mensagem,
      p_vaga_id: vagaId,
    })
  );
  await notificarComLog("enviar push de vaga fechada", () =>
    enviarPush(gestorProfile.id, { titulo, mensagem, url: "/notificacoes" })
  );
}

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

  if (profile?.papel !== "admin" && profile?.papel !== "diretoria") {
    return { error: "Sem permissão" } as const;
  }
  return { error: null } as const;
}

async function exigirCoordenadorRH() {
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

  if (profile?.papel !== "coordenador_rh") {
    return { error: "Sem permissão" } as const;
  }
  return { error: null } as const;
}

async function exigirGerenteDaUnidade(unidadeId: string) {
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
  if (profile?.papel !== "gerente") {
    return { error: "Sem permissão" } as const;
  }

  const { data: vinculo } = await supabase
    .from("profile_unidades")
    .select("profile_id")
    .eq("profile_id", user.id)
    .eq("unidade_id", unidadeId)
    .maybeSingle();
  if (!vinculo) {
    return { error: "Você não é gerente desta unidade" } as const;
  }
  return { error: null } as const;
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
    .select("funcionario_id")
    .eq("id", user.id)
    .single();
  if (!profile?.funcionario_id) {
    return { error: "Sua conta não está vinculada a um funcionário. Fale com o RH." };
  }

  const { data: funcionario } = await supabase
    .from("funcionarios")
    .select("unidade_id")
    .eq("id", profile.funcionario_id)
    .single();
  if (!funcionario?.unidade_id) {
    return { error: "Seu cadastro de funcionário não tem unidade definida. Fale com o RH." };
  }

  const { data: profileUnidades } = await supabase
    .from("profile_unidades")
    .select("unidade_id")
    .eq("profile_id", user.id);
  const unidadesPermitidas = new Set([
    funcionario.unidade_id,
    ...(profileUnidades ?? []).map((pu) => pu.unidade_id),
  ]);

  const unidadeId = data.unidade_id || funcionario.unidade_id;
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
      gestor_id: profile.funcionario_id,
      data_abertura: new Date().toISOString().slice(0, 10),
      sla_dias: 20,
      situacao,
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
      const motivoLabel =
        data.motivo === "aumento_de_quadro" ? "aumento de quadro" : "substituição";
      const titulo = "Nova solicitação aguardando sua aprovação";
      const mensagem = `Solicitação de ${motivoLabel} para ${cargoNome} (nº ${novaVaga.numero}) aguarda aprovação do gerente da unidade.`;

      // RLS de profiles só permite ler o próprio perfil ou ser admin; o gestor
      // que solicita a vaga não tem acesso aos perfis dos gerentes via o
      // client comum, por isso usa o client admin só para esta busca (mesmo
      // padrão de notificarGestorVagaFechada).
      const admin = createAdminClient();
      const { data: gerentes } = await admin
        .from("profile_unidades")
        .select("profiles(id, papel)")
        .eq("unidade_id", unidadeId);

      const gerenteIds = (gerentes ?? [])
        .map((g) => g.profiles)
        .filter((p) => !!p && p.papel === "gerente")
        .map((p) => p!.id);

      for (const gerenteId of gerenteIds) {
        await notificarComLog("notificar gerente de vaga pendente", () =>
          supabase.rpc("fn_criar_notificacao", {
            p_destinatario_id: gerenteId,
            p_tipo: "vaga_pendente_gerente",
            p_titulo: titulo,
            p_mensagem: mensagem,
            p_vaga_id: novaVaga.id,
          })
        );
        await notificarComLog("enviar push de vaga pendente ao gerente", () =>
          enviarPush(gerenteId, { titulo, mensagem, url: "/vagas" })
        );
      }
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
    .select("id")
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

  revalidatePath("/vagas");
  return { error: null };
}

export async function criarVaga(values: VagaFormValues) {
  const parsed = vagaFormSchema.safeParse(values);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const data = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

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
    recrutador_id: user?.id ?? null,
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
    .select("situacao, gestor_id, numero, recrutador_id, cargos(nome)")
    .eq("id", id)
    .single();

  const usuarioAtual = await obterUsuarioEPapel(supabase);
  const deveAutoAssumir =
    usuarioAtual?.papel === "recrutador" &&
    vagaAnterior?.situacao === "em_aberto" &&
    vagaAnterior?.recrutador_id == null;

  const { data: vagaAtualizada, error } = await supabase
    .from("vagas")
    .update({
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
      ...(situacao ? { situacao } : {}),
      ...(deveAutoAssumir ? { recrutador_id: usuarioAtual.userId } : {}),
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
    vagaAnterior?.situacao === "em_aberto" &&
    vagaAnterior?.recrutador_id == null;

  const { error } = await supabase
    .from("vagas")
    .update({
      situacao,
      ...(deveAutoAssumir ? { recrutador_id: usuarioAtual.userId } : {}),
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

export async function aprovarVaga(id: string) {
  const guard = await exigirAdmin();
  if (guard.error) return guard;

  const supabase = await createClient();
  const { data: vaga, error: errVaga } = await supabase
    .from("vagas")
    .select("gestor_id, numero, cargos(nome)")
    .eq("id", id)
    .single();
  if (errVaga) {
    console.error("aprovarVaga: falha ao buscar vaga", errVaga);
    return { error: errVaga.message };
  }

  const { error } = await supabase
    .from("vagas")
    .update({ situacao: "aguardando_rh" })
    .eq("id", id);

  if (error) {
    console.error("aprovarVaga: falha ao atualizar vaga", error);
    return { error: error.message };
  }

  after(async () => {
    const cargoNome = vaga.cargos?.nome ?? "vaga";
    const titulo = "Nova solicitação aguardando validação do RH";
    const mensagem = `Solicitação de ${cargoNome} (nº ${vaga.numero}) foi aprovada pela diretoria e aguarda validação do RH para entrar em recrutamento.`;
    await notificarComLog("notificar coordenador_rh de vaga pendente de validação", () =>
      supabase.rpc("fn_notificar_por_papel", {
        p_papel: "coordenador_rh",
        p_tipo: "vaga_pendente_rh",
        p_titulo: titulo,
        p_mensagem: mensagem,
        p_vaga_id: id,
      })
    );
    await notificarComLog("enviar push de vaga pendente de validação do RH", () =>
      enviarPushPorPapel(["coordenador_rh"], { titulo, mensagem, url: "/vagas" })
    );
  });

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function aprovarVagaGerente(id: string) {
  const supabase = await createClient();
  const { data: vaga, error: errVaga } = await supabase
    .from("vagas")
    .select("unidade_id, gestor_id, numero, motivo, cargos(nome)")
    .eq("id", id)
    .single();
  if (errVaga) {
    console.error("aprovarVagaGerente: falha ao buscar vaga", errVaga);
    return { error: errVaga.message };
  }

  const guard = await exigirGerenteDaUnidade(vaga.unidade_id);
  if (guard.error) return guard;

  const vaiParaDiretoria = vaga.motivo === "aumento_de_quadro";

  const { error } = await supabase
    .from("vagas")
    .update({ situacao: vaiParaDiretoria ? "aguardando_diretoria" : "aguardando_rh" })
    .eq("id", id);

  if (error) {
    console.error("aprovarVagaGerente: falha ao atualizar vaga", error);
    return { error: error.message };
  }

  after(async () => {
    const cargoNome = vaga.cargos?.nome ?? "vaga";

    if (vaiParaDiretoria) {
      const titulo = "Nova solicitação aguardando aprovação";
      const mensagem = `Solicitação de aumento de quadro para ${cargoNome} (nº ${vaga.numero}) foi aprovada pelo gerente e aguarda aprovação da diretoria.`;
      await notificarComLog("notificar admin de vaga pendente de aprovação", () =>
        supabase.rpc("fn_notificar_por_papel", {
          p_papel: "admin",
          p_tipo: "vaga_pendente_aprovacao",
          p_titulo: titulo,
          p_mensagem: mensagem,
          p_vaga_id: id,
        })
      );
      await notificarComLog("notificar diretoria de vaga pendente de aprovação", () =>
        supabase.rpc("fn_notificar_por_papel", {
          p_papel: "diretoria",
          p_tipo: "vaga_pendente_aprovacao",
          p_titulo: titulo,
          p_mensagem: mensagem,
          p_vaga_id: id,
        })
      );
      await notificarComLog("enviar push de vaga pendente de aprovação", () =>
        enviarPushPorPapel(["admin", "diretoria"], {
          titulo,
          mensagem,
          url: "/vagas",
        })
      );
    } else {
      const titulo = "Nova solicitação aguardando validação do RH";
      const mensagem = `Solicitação de ${cargoNome} (nº ${vaga.numero}) foi aprovada pelo gerente da unidade e aguarda validação do RH para entrar em recrutamento.`;
      await notificarComLog("notificar coordenador_rh de vaga pendente de validação", () =>
        supabase.rpc("fn_notificar_por_papel", {
          p_papel: "coordenador_rh",
          p_tipo: "vaga_pendente_rh",
          p_titulo: titulo,
          p_mensagem: mensagem,
          p_vaga_id: id,
        })
      );
      await notificarComLog("enviar push de vaga pendente de validação do RH", () =>
        enviarPushPorPapel(["coordenador_rh"], { titulo, mensagem, url: "/vagas" })
      );
    }
  });

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function rejeitarVagaGerente(id: string, motivo: string) {
  const supabase = await createClient();
  const { data: vaga, error: errVaga } = await supabase
    .from("vagas")
    .select("unidade_id, observacoes, gestor_id, numero, cargos(nome)")
    .eq("id", id)
    .single();
  if (errVaga) {
    console.error("rejeitarVagaGerente: falha ao buscar vaga", errVaga);
    return { error: errVaga.message };
  }

  const guard = await exigirGerenteDaUnidade(vaga.unidade_id);
  if (guard.error) return guard;

  const motivoTratado = motivo.trim();
  const rejeicao = `Rejeitado pelo gerente da unidade: ${motivoTratado}`;
  const observacoes = vaga?.observacoes ? `${vaga.observacoes}\n${rejeicao}` : rejeicao;

  const { error } = await supabase
    .from("vagas")
    .update({
      situacao: "rejeitado",
      observacoes,
      data_cancelamento: new Date().toISOString().slice(0, 10),
    })
    .eq("id", id);

  if (error) {
    console.error("rejeitarVagaGerente: falha ao atualizar vaga", error);
    return { error: error.message };
  }

  if (vaga?.gestor_id) {
    const gestorId = vaga.gestor_id;
    after(async () => {
      const admin = createAdminClient();
      const { data: gestorProfile } = await admin
        .from("profiles")
        .select("id")
        .eq("funcionario_id", gestorId)
        .maybeSingle();

      if (gestorProfile) {
        const cargoNome = vaga.cargos?.nome ?? "vaga";
        const titulo = "Solicitação de vaga rejeitada pelo gerente";
        const mensagem = `A solicitação de ${cargoNome} (nº ${vaga.numero}) foi rejeitada pelo gerente da unidade: ${motivoTratado}.`;
        await notificarComLog("notificar gestor de vaga rejeitada pelo gerente", () =>
          supabase.rpc("fn_criar_notificacao", {
            p_destinatario_id: gestorProfile.id,
            p_tipo: "vaga_rejeitada_gerente",
            p_titulo: titulo,
            p_mensagem: mensagem,
            p_vaga_id: id,
          })
        );
        await notificarComLog("enviar push de vaga rejeitada pelo gerente", () =>
          enviarPush(gestorProfile.id, { titulo, mensagem, url: "/notificacoes" })
        );
      }
    });
  }

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function rejeitarVaga(id: string, motivo: string) {
  const guard = await exigirAdmin();
  if (guard.error) return guard;

  const supabase = await createClient();
  const { data: vaga, error: errVaga } = await supabase
    .from("vagas")
    .select("observacoes, gestor_id, numero, cargos(nome)")
    .eq("id", id)
    .single();
  if (errVaga) {
    console.error("rejeitarVaga: falha ao buscar vaga", errVaga);
    return { error: errVaga.message };
  }

  const motivoTratado = motivo.trim();
  const rejeicao = `Rejeitado pela diretoria: ${motivoTratado}`;
  const observacoes = vaga?.observacoes ? `${vaga.observacoes}\n${rejeicao}` : rejeicao;

  const { error } = await supabase
    .from("vagas")
    .update({
      situacao: "rejeitado",
      observacoes,
      data_cancelamento: new Date().toISOString().slice(0, 10),
    })
    .eq("id", id);

  if (error) {
    console.error("rejeitarVaga: falha ao atualizar vaga", error);
    return { error: error.message };
  }

  if (vaga?.gestor_id) {
    const gestorId = vaga.gestor_id;
    after(async () => {
      const { data: gestorProfile } = await supabase
        .from("profiles")
        .select("id")
        .eq("funcionario_id", gestorId)
        .maybeSingle();

      if (gestorProfile) {
        const cargoNome = vaga.cargos?.nome ?? "vaga";
        const titulo = "Solicitação de vaga rejeitada";
        const mensagem = `A solicitação de ${cargoNome} (nº ${vaga.numero}) foi rejeitada pela diretoria: ${motivoTratado}.`;
        await notificarComLog("notificar gestor de vaga rejeitada", () =>
          supabase.rpc("fn_criar_notificacao", {
            p_destinatario_id: gestorProfile.id,
            p_tipo: "vaga_rejeitada",
            p_titulo: titulo,
            p_mensagem: mensagem,
            p_vaga_id: id,
          })
        );
        await notificarComLog("enviar push de vaga rejeitada", () =>
          enviarPush(gestorProfile.id, { titulo, mensagem, url: "/notificacoes" })
        );
      }
    });
  }

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function aprovarVagaRH(id: string) {
  const guard = await exigirCoordenadorRH();
  if (guard.error) return guard;

  const supabase = await createClient();
  const { data: vaga, error: errVaga } = await supabase
    .from("vagas")
    .select("gestor_id, numero, cargos(nome)")
    .eq("id", id)
    .single();
  if (errVaga) {
    console.error("aprovarVagaRH: falha ao buscar vaga", errVaga);
    return { error: errVaga.message };
  }

  const { error } = await supabase
    .from("vagas")
    .update({ situacao: "em_aberto", data_abertura: new Date().toISOString().slice(0, 10) })
    .eq("id", id);

  if (error) {
    console.error("aprovarVagaRH: falha ao atualizar vaga", error);
    return { error: error.message };
  }

  if (vaga?.gestor_id) {
    const gestorId = vaga.gestor_id;
    after(async () => {
      const admin = createAdminClient();
      const { data: gestorProfile } = await admin
        .from("profiles")
        .select("id")
        .eq("funcionario_id", gestorId)
        .maybeSingle();

      if (gestorProfile) {
        const cargoNome = vaga.cargos?.nome ?? "vaga";
        const titulo = "Solicitação de vaga aprovada pelo RH";
        const mensagem = `A solicitação de ${cargoNome} (nº ${vaga.numero}) foi validada pelo RH e entrou em recrutamento.`;
        await notificarComLog("notificar gestor de vaga aprovada pelo RH", () =>
          supabase.rpc("fn_criar_notificacao", {
            p_destinatario_id: gestorProfile.id,
            p_tipo: "vaga_aprovada_rh",
            p_titulo: titulo,
            p_mensagem: mensagem,
            p_vaga_id: id,
          })
        );
        await notificarComLog("enviar push de vaga aprovada pelo RH", () =>
          enviarPush(gestorProfile.id, { titulo, mensagem, url: "/notificacoes" })
        );
      }
    });
  }

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function rejeitarVagaRH(id: string, motivo: string) {
  const guard = await exigirCoordenadorRH();
  if (guard.error) return guard;

  const supabase = await createClient();
  const { data: vaga, error: errVaga } = await supabase
    .from("vagas")
    .select("observacoes, gestor_id, numero, cargos(nome)")
    .eq("id", id)
    .single();
  if (errVaga) {
    console.error("rejeitarVagaRH: falha ao buscar vaga", errVaga);
    return { error: errVaga.message };
  }

  const motivoTratado = motivo.trim();
  const rejeicao = `Rejeitado pelo RH: ${motivoTratado}`;
  const observacoes = vaga?.observacoes ? `${vaga.observacoes}\n${rejeicao}` : rejeicao;

  const { error } = await supabase
    .from("vagas")
    .update({
      situacao: "rejeitado",
      observacoes,
      data_cancelamento: new Date().toISOString().slice(0, 10),
    })
    .eq("id", id);

  if (error) {
    console.error("rejeitarVagaRH: falha ao atualizar vaga", error);
    return { error: error.message };
  }

  if (vaga?.gestor_id) {
    const gestorId = vaga.gestor_id;
    after(async () => {
      const admin = createAdminClient();
      const { data: gestorProfile } = await admin
        .from("profiles")
        .select("id")
        .eq("funcionario_id", gestorId)
        .maybeSingle();

      if (gestorProfile) {
        const cargoNome = vaga.cargos?.nome ?? "vaga";
        const titulo = "Solicitação de vaga rejeitada pelo RH";
        const mensagem = `A solicitação de ${cargoNome} (nº ${vaga.numero}) foi rejeitada pelo RH: ${motivoTratado}.`;
        await notificarComLog("notificar gestor de vaga rejeitada pelo RH", () =>
          supabase.rpc("fn_criar_notificacao", {
            p_destinatario_id: gestorProfile.id,
            p_tipo: "vaga_rejeitada_rh",
            p_titulo: titulo,
            p_mensagem: mensagem,
            p_vaga_id: id,
          })
        );
        await notificarComLog("enviar push de vaga rejeitada pelo RH", () =>
          enviarPush(gestorProfile.id, { titulo, mensagem, url: "/notificacoes" })
        );
      }
    });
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
      .eq("funcionario_id", vaga.gestor_id)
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
        enviarPush(gestorProfile.id, { titulo, mensagem, url: "/notificacoes" })
      );
    }
  }

  revalidatePath("/vagas");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function getHistoricoVaga(vagaId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("historico_status")
    .select(
      "id, situacao_anterior, situacao_nova, tipo_evento, alterado_em, observacao, profiles(funcionarios(nome))"
    )
    .eq("vaga_id", vagaId)
    .order("alterado_em", { ascending: false });

  if (error) {
    console.error("getHistoricoVaga: falha ao buscar histórico", error);
    return { error: error.message, data: null };
  }
  return { error: null, data };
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
      ...(deveAutoAssumir ? { recrutador_id: usuarioAtual.userId } : {}),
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

async function obterUsuarioEPapel(supabase: Awaited<ReturnType<typeof createClient>>) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("papel")
    .eq("id", user.id)
    .single();

  return { userId: user.id, papel: profile?.papel ?? null };
}

async function exigirRecrutador() {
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

  if (profile?.papel !== "recrutador") {
    return { error: "Sem permissão" } as const;
  }
  return { error: null } as const;
}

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
