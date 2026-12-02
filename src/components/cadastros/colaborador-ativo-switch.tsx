"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { alternarAtivoColaborador } from "@/lib/actions/colaboradores";

export function ColaboradorAtivoToggle({ id, ativo }: { id: string; ativo: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [ativoOtimista, setAtivoOtimista] = useOptimistic(ativo);

  function handleClick() {
    startTransition(async () => {
      setAtivoOtimista(!ativo);
      const result = await alternarAtivoColaborador(id, !ativo);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <Button variant="outline" size="sm" onClick={handleClick} disabled={isPending}>
      {ativoOtimista ? "Desativar" : "Reativar"}
    </Button>
  );
}
