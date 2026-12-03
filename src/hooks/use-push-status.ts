"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  salvarPushSubscription,
  removerPushSubscription,
  subscriptionPertenceAoUsuario,
} from "@/lib/actions/notificacoes";

export type PushStatus = "verificando" | "sem_suporte" | "bloqueado" | "nunca_ativado" | "ativo";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

export function usePushStatus() {
  const [status, setStatus] = useState<PushStatus>("verificando");
  const [carregando, setCarregando] = useState(false);

  const checar = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setStatus("sem_suporte");
      return;
    }
    if (Notification.permission === "denied") {
      setStatus("bloqueado");
      return;
    }
    try {
      const registration = await navigator.serviceWorker.register("/sw.js");
      const subscription = await registration.pushManager.getSubscription();
      const pertenceAoUsuario = subscription
        ? await subscriptionPertenceAoUsuario(subscription.endpoint)
        : false;
      setStatus(pertenceAoUsuario ? "ativo" : "nunca_ativado");
    } catch {
      setStatus("sem_suporte");
    }
  }, []);

  useEffect(() => {
    checar();
  }, [checar]);

  async function ativar() {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!publicKey) return;

    setCarregando(true);
    try {
      const permissaoAtual = Notification.permission;
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") {
        console.error("use-push-status: permissão de notificação negada", {
          permissaoAntes: permissaoAtual,
          permissaoDepois: permissao,
        });
        setStatus(permissao === "denied" ? "bloqueado" : "nunca_ativado");
        toast.error(
          permissaoAtual === "denied"
            ? "Notificações já estavam bloqueadas para este site — libere nas permissões do navegador e tente de novo."
            : "Permissão de notificação negada no navegador."
        );
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const json = subscription.toJSON();
      const { error } = await salvarPushSubscription({
        endpoint: subscription.endpoint,
        keys: { p256dh: json.keys!.p256dh, auth: json.keys!.auth },
      });
      if (error) {
        toast.error(error);
        return;
      }
      setStatus("ativo");
      toast.success("Notificações push ativadas neste navegador.");
    } catch (err) {
      console.error("use-push-status: falha ao ativar push", err);
      const mensagem = err instanceof Error ? err.message : "Erro desconhecido";
      toast.error(`Não foi possível ativar as notificações push: ${mensagem}`);
    } finally {
      setCarregando(false);
    }
  }

  async function desativar() {
    setCarregando(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await removerPushSubscription(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setStatus("nunca_ativado");
      toast.success("Notificações push desativadas neste navegador.");
    } catch {
      toast.error("Não foi possível desativar as notificações push.");
    } finally {
      setCarregando(false);
    }
  }

  return { status, carregando, ativar, desativar };
}
