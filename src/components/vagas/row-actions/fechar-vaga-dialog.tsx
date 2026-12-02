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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function FecharVagaDialog({
  open,
  onOpenChange,
  candidatoAprovado,
  onCandidatoAprovadoChange,
  dataFechamento,
  onDataFechamentoChange,
  dataAdmissao,
  onDataAdmissaoChange,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  candidatoAprovado: string;
  onCandidatoAprovadoChange: (value: string) => void;
  dataFechamento: string;
  onDataFechamentoChange: (value: string) => void;
  dataAdmissao: string;
  onDataAdmissaoChange: (value: string) => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Fechar vaga</DialogTitle>
          <DialogDescription>
            Informe quem foi admitido para calcular o acompanhamento do período de experiência.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">Candidato(a) aprovado(a)</Label>
            <Input
              autoFocus
              value={candidatoAprovado}
              onChange={(e) => onCandidatoAprovadoChange(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">Data de fechamento</Label>
            <Input
              type="date"
              value={dataFechamento}
              onChange={(e) => onDataFechamentoChange(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs text-muted-foreground">Data de admissão</Label>
            <Input
              type="date"
              value={dataAdmissao}
              onChange={(e) => onDataAdmissaoChange(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Voltar
          </Button>
          <Button disabled={!candidatoAprovado.trim() || !dataAdmissao} onClick={onConfirm}>
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
