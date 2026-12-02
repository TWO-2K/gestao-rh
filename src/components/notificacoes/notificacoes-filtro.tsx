"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlFilter } from "@/hooks/use-url-filter";

export function NotificacoesFiltro() {
  const { searchParams, setParam } = useUrlFilter();

  return (
    <Tabs
      value={searchParams.get("lida") ?? "todas"}
      onValueChange={(v) => setParam("lida", v, { clearValues: ["todas"] })}
    >
      <TabsList>
        <TabsTrigger value="todas">Todas</TabsTrigger>
        <TabsTrigger value="nao_lidas">Não lidas</TabsTrigger>
        <TabsTrigger value="lidas">Lidas</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
