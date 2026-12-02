"use client";

import { useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type TabValue = "unidades" | "setores" | "cargos" | "horarios_trabalho" | "colaboradores";
const ABAS: TabValue[] = ["unidades", "setores", "cargos", "horarios_trabalho", "colaboradores"];

export function CadastrosTabs({
  unidadesAction,
  setoresAction,
  cargosAction,
  horariosTrabalhoAction,
  colaboradoresAction,
  unidadesContent,
  setoresContent,
  cargosContent,
  horariosTrabalhoContent,
  colaboradoresContent,
}: {
  unidadesAction: ReactNode;
  setoresAction: ReactNode;
  cargosAction: ReactNode;
  horariosTrabalhoAction: ReactNode;
  colaboradoresAction: ReactNode;
  unidadesContent: ReactNode;
  setoresContent: ReactNode;
  cargosContent: ReactNode;
  horariosTrabalhoContent: ReactNode;
  colaboradoresContent: ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const abaNaUrl = searchParams.get("aba");
  const abaInicial: TabValue = ABAS.includes(abaNaUrl as TabValue)
    ? (abaNaUrl as TabValue)
    : "unidades";
  const [tab, setTabState] = useState<TabValue>(abaInicial);

  function setTab(novaAba: TabValue) {
    setTabState(novaAba);
    const params = new URLSearchParams(searchParams.toString());
    params.set("aba", novaAba);
    window.history.replaceState(null, "", `${pathname}?${params.toString()}`);
  }

  const actions: Record<TabValue, ReactNode> = {
    unidades: unidadesAction,
    setores: setoresAction,
    cargos: cargosAction,
    horarios_trabalho: horariosTrabalhoAction,
    colaboradores: colaboradoresAction,
  };

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="max-w-full overflow-x-auto">
          <TabsList>
            <TabsTrigger value="unidades">Unidades</TabsTrigger>
            <TabsTrigger value="setores">Setores</TabsTrigger>
            <TabsTrigger value="cargos">Cargos</TabsTrigger>
            <TabsTrigger value="horarios_trabalho">Horários de trabalho</TabsTrigger>
            <TabsTrigger value="colaboradores">Colaboradores</TabsTrigger>
          </TabsList>
        </div>
        {actions[tab]}
      </div>

      <TabsContent value="unidades" className="flex flex-col gap-4">
        {unidadesContent}
      </TabsContent>
      <TabsContent value="setores" className="flex flex-col gap-4">
        {setoresContent}
      </TabsContent>
      <TabsContent value="cargos" className="flex flex-col gap-4">
        {cargosContent}
      </TabsContent>
      <TabsContent value="horarios_trabalho" className="flex flex-col gap-4">
        {horariosTrabalhoContent}
      </TabsContent>
      <TabsContent value="colaboradores" className="flex flex-col gap-4">
        {colaboradoresContent}
      </TabsContent>
    </Tabs>
  );
}
