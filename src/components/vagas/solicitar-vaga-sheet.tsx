"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SolicitarVagaForm } from "./solicitar-vaga-form";
import { useRealtimeTable } from "@/hooks/use-realtime-table";
import { foiAtualizacaoLocal } from "@/lib/realtime-self-update";
import type { SolicitarVagaValues } from "@/lib/validators/vaga";

type Opcao = { id: string; nome: string };

export function SolicitarVagaSheet({
  cargos,
  setores,
  horariosTrabalho,
  cargoSetorMap,
  unidadesDisponiveis,
  trigger,
  vagaId,
  defaultValues,
  open: openProp,
  onOpenChange: onOpenChangeProp,
}: {
  cargos: Opcao[];
  setores: Opcao[];
  horariosTrabalho: Opcao[];
  cargoSetorMap: Record<string, string[]>;
  unidadesDisponiveis?: Opcao[];
  trigger?: React.ReactElement;
  vagaId?: string;
  defaultValues?: SolicitarVagaValues;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChangeProp ?? setInternalOpen;
  const [atualizadaPorOutro, setAtualizadaPorOutro] = useState(false);

  useEffect(() => {
    setAtualizadaPorOutro(false);
  }, [open, vagaId]);

  useRealtimeTable({
    table: "vagas",
    event: "UPDATE",
    enabled: open && !!vagaId,
    onChange: (payload) => {
      if (
        payload.new &&
        "id" in payload.new &&
        vagaId &&
        payload.new.id === vagaId &&
        !foiAtualizacaoLocal(vagaId)
      ) {
        setAtualizadaPorOutro(true);
      }
    },
  });

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {trigger && <SheetTrigger render={trigger} />}
      <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-[34rem]">
        <SheetHeader className="gap-2 px-6 pt-5 pb-2">
          <SheetTitle className="text-lg">
            {vagaId ? "Editar solicitação" : "Solicitar vaga"}
          </SheetTitle>
          <SheetDescription>
            {vagaId
              ? "Altere os dados da sua solicitação enquanto ela ainda estiver em aberto."
              : "Envie um pedido de abertura de vaga para o RH avaliar."}
          </SheetDescription>
        </SheetHeader>
        {atualizadaPorOutro && (
          <div className="px-6">
            <Alert>
              <RefreshCw className="size-4" />
              <AlertTitle>Esta vaga foi atualizada por outra pessoa</AlertTitle>
              <AlertDescription>
                <span>Os dados exibidos aqui podem estar desatualizados.</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    router.refresh();
                    setOpen(false);
                  }}
                >
                  Recarregar
                </Button>
              </AlertDescription>
            </Alert>
          </div>
        )}
        <div className="px-6 pb-6">
          <SolicitarVagaForm
            cargos={cargos}
            setores={setores}
            horariosTrabalho={horariosTrabalho}
            cargoSetorMap={cargoSetorMap}
            unidadesDisponiveis={unidadesDisponiveis}
            vagaId={vagaId}
            defaultValues={defaultValues}
            onSuccess={() => setOpen(false)}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
