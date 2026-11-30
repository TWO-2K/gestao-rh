"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

type Options = {
  table: string;
  schema?: string;
  event?: "INSERT" | "UPDATE" | "DELETE" | "*";
  onChange: () => void;
  enabled?: boolean;
};

export function useRealtimeTable({
  table,
  schema = "public",
  event = "*",
  onChange,
  enabled = true,
}: Options) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!enabled) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`rt:${schema}:${table}`)
      .on("postgres_changes", { event, schema, table }, () => onChangeRef.current())
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [table, schema, event, enabled]);
}
