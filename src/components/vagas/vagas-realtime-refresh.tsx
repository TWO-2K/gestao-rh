"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useRealtimeTable } from "@/hooks/use-realtime-table";

export function VagasRealtimeRefresh() {
  const router = useRouter();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  useRealtimeTable({
    table: "vagas",
    onChange: () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      // Debounce maior: importação de planilha pode gerar vários INSERTs em sequência.
      timeoutRef.current = setTimeout(() => router.refresh(), 500);
    },
    onReconnect: () => router.refresh(),
  });

  return null;
}
