"use client";

import { useRef } from "react";
import { Input } from "@/components/ui/input";
import { useUrlFilter } from "@/hooks/use-url-filter";

export function ColaboradoresFiltro() {
  const { searchParams, setParam } = useUrlFilter();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  return (
    <Input
      placeholder="Buscar por nome ou e-mail..."
      defaultValue={searchParams.get("busca_colaboradores") ?? ""}
      className="w-full rounded-md shadow-sm sm:w-80"
      onChange={(e) => {
        const value = e.target.value;
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
          setParam("busca_colaboradores", value || null, {
            resetKeys: ["pagina_colaboradores"],
          });
        }, 400);
      }}
    />
  );
}
