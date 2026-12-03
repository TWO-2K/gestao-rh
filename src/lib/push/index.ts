import { setVapidDetails, sendNotification } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLogoUrlAdmin } from "@/lib/data/config";
import type { PapelUsuario } from "@/types/database";

let configurado = false;

function garantirConfiguracao() {
  if (configurado) return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return;

  setVapidDetails(subject, publicKey, privateKey);
  configurado = true;
}

async function enviarParaSubscriptions(
  admin: ReturnType<typeof createAdminClient>,
  subscriptions: { id: string; endpoint: string; p256dh: string; auth: string }[],
  payload: { titulo: string; mensagem: string; url?: string; icone?: string | null }
) {
  const body = JSON.stringify(payload);
  let sucesso = 0;
  let erro: string | undefined;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          body,
          { urgency: "high", TTL: 60 }
        );
        sucesso += 1;
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("push_subscriptions").delete().eq("id", sub.id);
        }
        erro = err instanceof Error ? err.message : "Erro desconhecido ao enviar push";
      }
    })
  );

  return { sucesso, erro };
}

async function registrarEntrega(
  admin: ReturnType<typeof createAdminClient>,
  params: {
    destinatarioId: string;
    titulo: string;
    mensagem: string;
    status: "enviado" | "parcial" | "falhou" | "sem_subscription";
    total: number;
    sucesso: number;
    erro?: string;
  }
) {
  await admin.from("push_entregas").insert({
    destinatario_id: params.destinatarioId,
    titulo: params.titulo,
    mensagem: params.mensagem,
    status: params.status,
    total_subscriptions: params.total,
    sucesso_subscriptions: params.sucesso,
    erro: params.erro ?? null,
  });
}

async function enviarEregistrar(
  admin: ReturnType<typeof createAdminClient>,
  destinatarioId: string,
  payload: { titulo: string; mensagem: string; url?: string; icone?: string | null }
) {
  const { data: subscriptions } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("profile_id", destinatarioId);

  if (!subscriptions || subscriptions.length === 0) {
    await registrarEntrega(admin, {
      destinatarioId,
      titulo: payload.titulo,
      mensagem: payload.mensagem,
      status: "sem_subscription",
      total: 0,
      sucesso: 0,
    });
    return;
  }

  const { sucesso, erro } = await enviarParaSubscriptions(admin, subscriptions, payload);
  const status =
    sucesso === subscriptions.length ? "enviado" : sucesso > 0 ? "parcial" : "falhou";

  await registrarEntrega(admin, {
    destinatarioId,
    titulo: payload.titulo,
    mensagem: payload.mensagem,
    status,
    total: subscriptions.length,
    sucesso,
    erro,
  });
}

/**
 * Envia um push para todos os dispositivos cadastrados de um profile.
 * Usa o client admin (service role) porque quem dispara o push (ex.: a diretoria
 * aprovando uma vaga) não é o mesmo usuário que vai recebê-lo — a RLS de
 * push_subscriptions só permite ao próprio dono ler suas subscriptions.
 *
 * Toda tentativa (sucesso, falha ou ausência de subscription) é registrada em
 * `push_entregas`, visível em Configurações — cobre só o envio pelo nosso
 * servidor; a entrega final no aparelho do destinatário depende do serviço de
 * push do navegador/SO e não é rastreável por aqui.
 */
export async function enviarPush(
  destinatarioId: string,
  payload: { titulo: string; mensagem: string; url?: string }
) {
  garantirConfiguracao();
  const admin = createAdminClient();

  if (!configurado) {
    await registrarEntrega(admin, {
      destinatarioId,
      titulo: payload.titulo,
      mensagem: payload.mensagem,
      status: "falhou",
      total: 0,
      sucesso: 0,
      erro: "Chaves VAPID não configuradas no servidor",
    });
    return;
  }

  const icone = await getLogoUrlAdmin(admin);
  await enviarEregistrar(admin, destinatarioId, { ...payload, icone });
}

/**
 * Envia um push para todos os usuários com um dos papéis informados (ex.:
 * avisar admin+diretoria quando um gestor solicita aumento de quadro).
 */
export async function enviarPushPorPapel(
  papeis: PapelUsuario[],
  payload: { titulo: string; mensagem: string; url?: string }
) {
  garantirConfiguracao();
  const admin = createAdminClient();

  const { data: profiles } = await admin.from("profiles").select("id").in("papel", papeis);
  if (!profiles || profiles.length === 0) return;

  if (!configurado) {
    await Promise.all(
      profiles.map((p) =>
        registrarEntrega(admin, {
          destinatarioId: p.id,
          titulo: payload.titulo,
          mensagem: payload.mensagem,
          status: "falhou",
          total: 0,
          sucesso: 0,
          erro: "Chaves VAPID não configuradas no servidor",
        })
      )
    );
    return;
  }

  const icone = await getLogoUrlAdmin(admin);
  await Promise.all(profiles.map((p) => enviarEregistrar(admin, p.id, { ...payload, icone })));
}
