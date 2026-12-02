"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useRealtimeTable } from "@/hooks/use-realtime-table";

export function NotificacoesListaRealtime() {
  const router = useRouter();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  useRealtimeTable({
    table: "notificacoes",
    onChange: () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => router.refresh(), 300);
    },
    onReconnect: () => router.refresh(),
  });

  return null;
}
