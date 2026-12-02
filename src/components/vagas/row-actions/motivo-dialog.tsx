"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export type MotivoAcao = "cancelar" | "rejeitar" | "rejeitar_gerente" | "rejeitar_rh";

export function MotivoDialog({
  motivoAcao,
  onOpenChange,
  motivoTexto,
  onMotivoTextoChange,
  onConfirm,
}: {
  motivoAcao: MotivoAcao | null;
  onOpenChange: (open: boolean) => void;
  motivoTexto: string;
  onMotivoTextoChange: (value: string) => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={motivoAcao !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {motivoAcao === "cancelar" ? "Cancelar vaga" : "Rejeitar solicitação"}
          </DialogTitle>
          <DialogDescription>
            {motivoAcao === "cancelar"
              ? "Informe o motivo do cancelamento. O gestor que solicitou a vaga será notificado."
              : "Informe o motivo da rejeição. O gestor que solicitou a vaga será notificado."}
          </DialogDescription>
        </DialogHeader>
        <Textarea
          autoFocus
          placeholder="Motivo..."
          value={motivoTexto}
          onChange={(e) => onMotivoTextoChange(e.target.value)}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Voltar
          </Button>
          <Button variant="destructive" disabled={!motivoTexto.trim()} onClick={onConfirm}>
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
