"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { enviarPush, enviarPushPorPapel } from "@/lib/push";
import { exigirAdmin, exigirCoordenadorRH, exigirGerenteDaUnidade, notificarComLog } from "./helpers";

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

    if (vaga.gestor_id) {
      const admin = createAdminClient();
      const { data: gestorProfile } = await admin
        .from("profiles")
        .select("id")
        .eq("colaborador_id", vaga.gestor_id)
        .maybeSingle();

      if (gestorProfile) {
        const tituloGestor = "Solicitação aprovada pela diretoria";
        const mensagemGestor = `A solicitação de ${cargoNome} (nº ${vaga.numero}) foi aprovada pela diretoria e segue para validação do RH.`;
        await notificarComLog("notificar gestor de vaga aprovada pela diretoria", () =>
          supabase.rpc("fn_criar_notificacao", {
            p_destinatario_id: gestorProfile.id,
            p_tipo: "vaga_aprovada",
            p_titulo: tituloGestor,
            p_mensagem: mensagemGestor,
            p_vaga_id: id,
          })
        );
        await notificarComLog("enviar push de vaga aprovada pela diretoria", () =>
          enviarPush(gestorProfile.id, { titulo: tituloGestor, mensagem: mensagemGestor, url: "/notificacoes" })
        );
      }
    }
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

      if (vaga.gestor_id) {
        const admin = createAdminClient();
        const { data: gestorProfile } = await admin
          .from("profiles")
          .select("id")
          .eq("colaborador_id", vaga.gestor_id)
          .maybeSingle();

        if (gestorProfile) {
          const tituloGestor = "Solicitação aprovada pelo gerente";
          const mensagemGestor = `A solicitação de aumento de quadro para ${cargoNome} (nº ${vaga.numero}) foi aprovada pelo gerente da unidade e segue para aprovação da diretoria.`;
          await notificarComLog("notificar gestor de vaga aprovada pelo gerente", () =>
            supabase.rpc("fn_criar_notificacao", {
              p_destinatario_id: gestorProfile.id,
              p_tipo: "vaga_aprovada_gerente",
              p_titulo: tituloGestor,
              p_mensagem: mensagemGestor,
              p_vaga_id: id,
            })
          );
          await notificarComLog("enviar push de vaga aprovada pelo gerente", () =>
            enviarPush(gestorProfile.id, { titulo: tituloGestor, mensagem: mensagemGestor, url: "/notificacoes" })
          );
        }
      }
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

      if (vaga.gestor_id) {
        const admin = createAdminClient();
        const { data: gestorProfile } = await admin
          .from("profiles")
          .select("id")
          .eq("colaborador_id", vaga.gestor_id)
          .maybeSingle();

        if (gestorProfile) {
          const tituloGestor = "Solicitação aprovada pelo gerente";
          const mensagemGestor = `A solicitação de ${cargoNome} (nº ${vaga.numero}) foi aprovada pelo gerente da unidade e segue para validação do RH.`;
          await notificarComLog("notificar gestor de vaga aprovada pelo gerente", () =>
            supabase.rpc("fn_criar_notificacao", {
              p_destinatario_id: gestorProfile.id,
              p_tipo: "vaga_aprovada_gerente",
              p_titulo: tituloGestor,
              p_mensagem: mensagemGestor,
              p_vaga_id: id,
            })
          );
          await notificarComLog("enviar push de vaga aprovada pelo gerente", () =>
            enviarPush(gestorProfile.id, { titulo: tituloGestor, mensagem: mensagemGestor, url: "/notificacoes" })
          );
        }
      }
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
        .eq("colaborador_id", gestorId)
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
        .eq("colaborador_id", gestorId)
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
        .eq("colaborador_id", gestorId)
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
        .eq("colaborador_id", gestorId)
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
