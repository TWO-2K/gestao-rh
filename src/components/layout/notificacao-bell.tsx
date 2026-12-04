"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { marcarComoLida, marcarTodasComoLidas } from "@/lib/actions/notificacoes";
import { TIPO_NOTIFICACAO_LABEL } from "@/lib/constants";
import { PushStatusButton } from "@/components/layout/push-status-button";
import { usePushStatus } from "@/hooks/use-push-status";
import { useRealtimeTable } from "@/hooks/use-realtime-table";
import { cn } from "@/lib/utils";
import type { Tables } from "@/types/database";

type Notificacao = Pick<
  Tables<"notificacoes">,
  "id" | "tipo" | "titulo" | "mensagem" | "vaga_id" | "lida" | "lida_em" | "created_at"
>;

function formatarDataHora(data: string) {
  return new Date(data).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function CardNotificacao({ n, abrir }: { n: Notificacao; abrir: (n: Notificacao) => void }) {
  return (
    <button
      onClick={() => abrir(n)}
      className={cn(
        "flex w-full min-w-0 flex-col gap-0.5 rounded-md border bg-card px-2.5 py-2 text-left text-sm transition-colors hover:bg-muted",
        !n.lida ? "border-border border-l-4 border-l-red-600" : "border-border"
      )}
    >
      <span className={cn("break-words", n.lida ? "font-medium" : "font-semibold")}>
        {n.titulo}
      </span>
      <p className="text-xs break-words text-muted-foreground">{n.mensagem}</p>
      <span className="text-[11px] text-muted-foreground">
        {TIPO_NOTIFICACAO_LABEL[n.tipo] ?? n.tipo} · {formatarDataHora(n.created_at)}
      </span>
    </button>
  );
}

function ListaNotificacoes({
  notificacoes,
  abrir,
  fechar,
  className,
}: {
  notificacoes: Notificacao[];
  abrir: (n: Notificacao) => void;
  fechar: () => void;
  className?: string;
}) {
  const naoLidas = notificacoes.filter((n) => !n.lida);
  const lidas = notificacoes.filter((n) => n.lida);

  return (
    <>
      <div className={cn("flex flex-col gap-2 p-2", className)}>
        {notificacoes.length === 0 && (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">
            Nenhuma notificação por aqui.
          </p>
        )}
        {naoLidas.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="px-0.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Não lidas
            </span>
            {naoLidas.map((n) => (
              <CardNotificacao key={n.id} n={n} abrir={abrir} />
            ))}
          </div>
        )}
        {lidas.length > 0 && (
          <div className="flex flex-col gap-2">
            {naoLidas.length > 0 && (
              <span className="px-0.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Lidas
              </span>
            )}
            {lidas.map((n) => (
              <CardNotificacao key={n.id} n={n} abrir={abrir} />
            ))}
          </div>
        )}
      </div>

      <Button
        variant="ghost"
        size="sm"
        className="w-full rounded-t-none border-t text-xs"
        onClick={fechar}
        render={<Link href="/notificacoes" />}
        nativeButton={false}
      >
        Ver todas
      </Button>
    </>
  );
}

export function NotificacaoBell({
  notificacoes,
  contagemNaoLida,
}: {
  notificacoes: Notificacao[];
  contagemNaoLida: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { status: pushStatus } = usePushStatus();
  const pushPrecisaAtencao = pushStatus !== "verificando" && pushStatus !== "ativo";
  const [notificacoesOtimistas, marcarLidaOtimista] = useOptimistic(
    notificacoes,
    (state, action: { tipo: "uma"; id: string } | { tipo: "todas" }) =>
      action.tipo === "todas"
        ? state.map((n) => ({ ...n, lida: true }))
        : state.map((n) => (n.id === action.id ? { ...n, lida: true } : n))
  );
  const [contagemOtimista, atualizarContagemOtimista] = useOptimistic(
    contagemNaoLida,
    (state, action: { tipo: "uma" } | { tipo: "todas" }) =>
      action.tipo === "todas" ? 0 : Math.max(0, state - 1)
  );

  const refreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (refreshTimeoutRef.current) clearTimeout(refreshTimeoutRef.current);
    };
  }, []);

  useRealtimeTable({
    table: "notificacoes",
    onChange: () => {
      if (refreshTimeoutRef.current) clearTimeout(refreshTimeoutRef.current);
      refreshTimeoutRef.current = setTimeout(() => router.refresh(), 300);
    },
    onReconnect: () => router.refresh(),
  });

  function abrir(notificacao: Notificacao) {
    if (!notificacao.lida) {
      startTransition(async () => {
        marcarLidaOtimista({ tipo: "uma", id: notificacao.id });
        atualizarContagemOtimista({ tipo: "uma" });
        await marcarComoLida(notificacao.id);
        router.refresh();
      });
    }
    setOpen(false);
    if (["vaga_pendente_aprovacao", "vaga_pendente_gerente", "vaga_pendente_rh"].includes(notificacao.tipo)) {
      router.push(notificacao.vaga_id ? `/aprovacoes?vaga=${notificacao.vaga_id}` : "/aprovacoes");
    }
  }

  function marcarTudo() {
    startTransition(async () => {
      marcarLidaOtimista({ tipo: "todas" });
      atualizarContagemOtimista({ tipo: "todas" });
      await marcarTodasComoLidas();
      router.refresh();
    });
  }

  const sino = (
    <Button variant="ghost" size="icon" className="relative size-8">
      <Bell className="size-4" />
      {contagemOtimista > 0 && (
        <Badge className="absolute -top-1 -right-1 size-4 justify-center rounded-full p-0 text-[10px] bg-red-600 text-white dark:bg-red-600">
          {contagemOtimista > 9 ? "9+" : contagemOtimista}
        </Badge>
      )}
      {contagemOtimista === 0 && pushPrecisaAtencao && (
        <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-amber-500 ring-2 ring-background" />
      )}
    </Button>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={sino} />
      <PopoverContent
        align="end"
        className="w-[min(20rem,calc(100vw-2rem))] border border-border p-0 shadow-lg"
      >
        <PopoverHeader className="px-3 pt-3">
          <div className="flex items-center justify-between gap-2">
            <PopoverTitle>Notificações</PopoverTitle>
            <div className="flex items-center gap-1">
              <PushStatusButton />
              {contagemOtimista > 0 && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  onClick={marcarTudo}
                  disabled={isPending}
                  title="Marcar todas como lidas"
                >
                  <CheckCheck className="size-4" />
                </Button>
              )}
            </div>
          </div>
        </PopoverHeader>
        <ListaNotificacoes
          notificacoes={notificacoesOtimistas}
          abrir={abrir}
          fechar={() => setOpen(false)}
          className="max-h-80 overflow-y-auto"
        />
      </PopoverContent>
    </Popover>
  );
}
