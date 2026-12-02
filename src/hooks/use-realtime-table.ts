"use client";

import { useEffect, useRef } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

type Options = {
  table: string;
  schema?: string;
  event?: "INSERT" | "UPDATE" | "DELETE" | "*";
  onChange: (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => void;
  // Chamado quando a aba volta a ficar visível/em foco, sem payload (não é
  // um evento real do Postgres). Serve de rede de segurança para quando o
  // WebSocket do Realtime cai silenciosamente em background e não reconecta
  // a tempo de reenviar o evento perdido.
  onReconnect?: () => void;
  enabled?: boolean;
};

let instanceCounter = 0;

export function useRealtimeTable({
  table,
  schema = "public",
  event = "*",
  onChange,
  onReconnect,
  enabled = true,
}: Options) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onReconnectRef = useRef(onReconnect);
  onReconnectRef.current = onReconnect;

  // Cada chamada do hook precisa do seu próprio canal: se duas instâncias
  // (ex. sino desktop + mobile) usassem o mesmo nome, a segunda reaproveitaria
  // o canal já inscrito pela primeira e o `.on()` falharia com
  // "cannot add postgres_changes callbacks after subscribe()".
  const instanceIdRef = useRef<number | null>(null);
  if (instanceIdRef.current === null) {
    instanceIdRef.current = ++instanceCounter;
  }

  useEffect(() => {
    if (!enabled) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`rt:${schema}:${table}:${instanceIdRef.current}`)
      .on("postgres_changes", { event, schema, table }, (payload) => onChangeRef.current(payload))
      .subscribe();

    const aoVoltarFoco = () => {
      if (document.visibilityState === "visible") onReconnectRef.current?.();
    };
    document.addEventListener("visibilitychange", aoVoltarFoco);
    window.addEventListener("focus", aoVoltarFoco);

    return () => {
      document.removeEventListener("visibilitychange", aoVoltarFoco);
      window.removeEventListener("focus", aoVoltarFoco);
      supabase.removeChannel(channel);
    };
  }, [table, schema, event, enabled]);
}
