"use client";

import { BellRing, BellOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePushStatus } from "@/hooks/use-push-status";
import { useInstallPrompt } from "@/hooks/use-install-prompt";

export function PushStatusButton() {
  const { status, carregando, ativar, desativar } = usePushStatus();
  const { podeInstalar, instalar } = useInstallPrompt();

  if (status === "verificando") return null;

  function onClick() {
    if (status === "ativo") return void desativar();
    if (status === "nunca_ativado") return void ativar();
    if (status === "bloqueado") {
      toast.error(
        "Notificações bloqueadas para este site — libere nas permissões do navegador."
      );
      return;
    }
    if (podeInstalar) return void instalar();
    toast.error("Notificações push não são suportadas neste navegador.");
  }

  const ativo = status === "ativo";

  return (
    <Button
      variant="ghost"
      size="icon"
      className={ativo ? "size-7" : "size-7 text-amber-600 dark:text-amber-500"}
      disabled={carregando}
      onClick={onClick}
      title={
        ativo
          ? "Notificações push ativas — toque para desativar"
          : "Notificações push desativadas — toque para ativar"
      }
    >
      {ativo ? <BellRing className="size-4" /> : <BellOff className="size-4" />}
    </Button>
  );
}
