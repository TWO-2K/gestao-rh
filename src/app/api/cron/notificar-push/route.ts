import { NextRequest, NextResponse } from "next/server";
import { enviarPush } from "@/lib/push";

export const maxDuration = 30;

/**
 * Chamado só pelo trigger fn_notificar_push_notificacao (pg_net, via
 * supabase/migrations/20261125000006_notificacao_push_webhook.sql) quando o
 * job de vencimento de experiência cria uma notificação — essa é a única
 * notificação do app que nasce dentro do Postgres (pg_cron), então é a única
 * que não tem um server action no mesmo request para disparar o enviarPush.
 */
export async function POST(request: NextRequest) {
  const secret = request.headers.get("x-cron-secret");
  if (!secret || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON inválido" }, { status: 400 });
  }

  const { destinatario_id, titulo, mensagem, url } = body as {
    destinatario_id?: string;
    titulo?: string;
    mensagem?: string;
    url?: string;
  };

  if (!destinatario_id || !titulo || !mensagem) {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  }

  try {
    await enviarPush(destinatario_id, { titulo, mensagem, url });
  } catch (err) {
    console.error("cron/notificar-push: falha ao enviar push", err);
    return NextResponse.json({ error: "Falha ao enviar push" }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
