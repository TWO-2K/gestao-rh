"use client";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export type AprovarAcao = "gerente" | "diretoria" | "rh";

export function AprovarVagaDialog({
  aprovarAcao,
  onOpenChange,
  onConfirm,
}: {
  aprovarAcao: AprovarAcao | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const descricao =
    aprovarAcao === "diretoria"
      ? "A vaga seguirá para aprovação do RH."
      : aprovarAcao === "rh"
        ? "A vaga será liberada para recrutamento."
        : "A vaga seguirá para a próxima etapa de aprovação.";

  return (
    <AlertDialog open={aprovarAcao !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Aprovar vaga?</AlertDialogTitle>
          <AlertDialogDescription>{descricao}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button onClick={onConfirm}>Confirmar aprovação</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
