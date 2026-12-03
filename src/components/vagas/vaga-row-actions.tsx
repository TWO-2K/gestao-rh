"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  UserCheck,
  UserX,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  alterarSituacaoVaga,
  alterarSuspensaoVaga,
  aprovarVaga,
  aprovarVagaGerente,
  aprovarVagaRH,
  assumirVaga,
  cancelarVaga,
  liberarVaga,
  rejeitarVaga,
  rejeitarVagaGerente,
  rejeitarVagaRH,
} from "@/lib/actions/vagas";
import type { SituacaoVaga } from "@/types/database";
import { marcarAtualizacaoLocal } from "@/lib/realtime-self-update";
import { FecharVagaDialog } from "@/components/vagas/row-actions/fechar-vaga-dialog";
import { AprovarVagaDialog, type AprovarAcao } from "@/components/vagas/row-actions/aprovar-vaga-dialog";
import { MotivoDialog, type MotivoAcao } from "@/components/vagas/row-actions/motivo-dialog";

export function VagaRowActions({
  vagaId,
  situacao,
  suspensa,
  variant = "menu",
  isAdmin = false,
  isGerenteDaUnidade = false,
  isCoordenadorRH = false,
  isGestor = false,
  somenteLeitura = false,
  recrutadorId = null,
  recrutadorNome = null,
  currentUserId,
}: {
  vagaId: string;
  situacao: SituacaoVaga;
  suspensa: boolean;
  variant?: "menu" | "buttons" | "card";
  isAdmin?: boolean;
  isGerenteDaUnidade?: boolean;
  isCoordenadorRH?: boolean;
  isGestor?: boolean;
  somenteLeitura?: boolean;
  recrutadorId?: string | null;
  recrutadorNome?: string | null;
  currentUserId?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [situacaoOtimista, setSituacaoOtimista] = useOptimistic(situacao);
  const [suspensaOtimista, setSuspensaOtimista] = useOptimistic(suspensa);
  const [recrutadorIdOtimista, setRecrutadorIdOtimista] = useOptimistic(recrutadorId);
  const [motivoAcao, setMotivoAcao] = useState<MotivoAcao | null>(null);
  const [aprovarAcao, setAprovarAcao] = useState<AprovarAcao | null>(null);
  const [motivoTexto, setMotivoTexto] = useState("");
  const [fecharDialogAberto, setFecharDialogAberto] = useState(false);
  const [candidatoAprovado, setCandidatoAprovado] = useState("");
  const [dataAdmissao, setDataAdmissao] = useState("");
  const [dataFechamento, setDataFechamento] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  function alterar(situacaoNova: "em_aberto") {
    startTransition(async () => {
      marcarAtualizacaoLocal(vagaId);
      setSituacaoOtimista(situacaoNova);
      const result = await alterarSituacaoVaga(vagaId, situacaoNova);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Situação da vaga atualizada");
      router.refresh();
    });
  }

  function abrirFecharDialog() {
    setCandidatoAprovado("");
    setDataAdmissao("");
    setDataFechamento(new Date().toISOString().slice(0, 10));
    setFecharDialogAberto(true);
  }

  function confirmarFechamento() {
    const candidato = candidatoAprovado;
    const admissao = dataAdmissao;
    const fechamento = dataFechamento;
    setFecharDialogAberto(false);
    const toastId = toast.loading("Fechando vaga...");
    startTransition(async () => {
      marcarAtualizacaoLocal(vagaId);
      const result = await alterarSituacaoVaga(vagaId, "fechado", {
        data_fechamento: fechamento,
        data_admissao: admissao,
        candidato_aprovado: candidato,
      });
      if (result.error) {
        toast.error(result.error, { id: toastId });
        router.refresh();
        return;
      }
      toast.success("Vaga fechada", { id: toastId });
      router.refresh();
    });
  }

  function alternarSuspensao() {
    startTransition(async () => {
      marcarAtualizacaoLocal(vagaId);
      const novaSuspensa = !suspensaOtimista;
      setSuspensaOtimista(novaSuspensa);
      const result = await alterarSuspensaoVaga(vagaId, novaSuspensa);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(novaSuspensa ? "Vaga suspensa" : "Vaga reativada");
      router.refresh();
    });
  }

  function confirmarAprovacao() {
    const acao = aprovarAcao;
    setAprovarAcao(null);
    const toastId = toast.loading("Aprovando vaga...");
    startTransition(async () => {
      marcarAtualizacaoLocal(vagaId);
      const result =
        acao === "gerente"
          ? await aprovarVagaGerente(vagaId)
          : acao === "rh"
            ? await aprovarVagaRH(vagaId)
            : await aprovarVaga(vagaId);

      if (result.error) {
        toast.error(result.error, { id: toastId });
        router.refresh();
        return;
      }
      const mensagem =
        acao === "rh" ? "Vaga aprovada e liberada para recrutamento" : "Vaga aprovada";
      toast.success(mensagem, { id: toastId });
      router.refresh();
    });
  }

  function assumir() {
    startTransition(async () => {
      marcarAtualizacaoLocal(vagaId);
      setRecrutadorIdOtimista(currentUserId ?? null);
      const result = await assumirVaga(vagaId);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Vaga assumida");
      router.refresh();
    });
  }

  function liberar() {
    startTransition(async () => {
      marcarAtualizacaoLocal(vagaId);
      setRecrutadorIdOtimista(null);
      const result = await liberarVaga(vagaId);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Vaga liberada");
      router.refresh();
    });
  }

  function abrirMotivoDialog(acao: MotivoAcao) {
    setMotivoTexto("");
    setMotivoAcao(acao);
  }

  function confirmarMotivo() {
    const motivo = motivoTexto.trim();
    if (!motivo) return;

    const acao = motivoAcao;
    setMotivoAcao(null);
    const toastId = toast.loading(acao === "cancelar" ? "Cancelando vaga..." : "Rejeitando vaga...");
    startTransition(async () => {
      marcarAtualizacaoLocal(vagaId);
      const result =
        acao === "cancelar"
          ? await cancelarVaga(vagaId, motivo)
          : acao === "rejeitar_gerente"
            ? await rejeitarVagaGerente(vagaId, motivo)
            : acao === "rejeitar_rh"
              ? await rejeitarVagaRH(vagaId, motivo)
              : await rejeitarVaga(vagaId, motivo);

      if (result.error) {
        toast.error(result.error, { id: toastId });
        router.refresh();
        return;
      }
      toast.success(acao === "cancelar" ? "Vaga cancelada" : "Vaga rejeitada", { id: toastId });
      router.refresh();
    });
  }

  const fecharDialog = (
    <FecharVagaDialog
      open={fecharDialogAberto}
      onOpenChange={setFecharDialogAberto}
      candidatoAprovado={candidatoAprovado}
      onCandidatoAprovadoChange={setCandidatoAprovado}
      dataFechamento={dataFechamento}
      onDataFechamentoChange={setDataFechamento}
      dataAdmissao={dataAdmissao}
      onDataAdmissaoChange={setDataAdmissao}
      onConfirm={confirmarFechamento}
    />
  );

  const aprovarDialog = (
    <AprovarVagaDialog
      aprovarAcao={aprovarAcao}
      onOpenChange={(open) => {
        if (!open) setAprovarAcao(null);
      }}
      onConfirm={confirmarAprovacao}
    />
  );

  const motivoDialog = (
    <MotivoDialog
      motivoAcao={motivoAcao}
      onOpenChange={(open) => {
        if (!open) setMotivoAcao(null);
      }}
      motivoTexto={motivoTexto}
      onMotivoTextoChange={setMotivoTexto}
      onConfirm={confirmarMotivo}
    />
  );

  const vagaCancelavelPeloGestor = situacaoOtimista === "pendente_gerente";

  if (isGestor && vagaCancelavelPeloGestor) {
    return (
      <>
        <Button size="sm" variant="destructive" onClick={() => abrirMotivoDialog("cancelar")}>
          <XCircle className="size-3.5" />
          Cancelar
        </Button>
        {motivoDialog}
      </>
    );
  }

  if (situacaoOtimista === "pendente_gerente" && isGerenteDaUnidade) {
    return (
      <>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            onClick={() => setAprovarAcao("gerente")}
            className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-700"
          >
            <CheckCircle2 className="size-3.5" />
            Aprovar
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => abrirMotivoDialog("rejeitar_gerente")}
          >
            <XCircle className="size-3.5" />
            Rejeitar
          </Button>
        </div>
        {motivoDialog}
        {aprovarDialog}
      </>
    );
  }

  if (situacaoOtimista === "pendente_gerente") {
    return null;
  }

  if (situacaoOtimista === "aguardando_diretoria" && isAdmin) {
    return (
      <>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            onClick={() => setAprovarAcao("diretoria")}
            className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-700"
          >
            <CheckCircle2 className="size-3.5" />
            Aprovar
          </Button>
          <Button size="sm" variant="destructive" onClick={() => abrirMotivoDialog("rejeitar")}>
            <XCircle className="size-3.5" />
            Rejeitar
          </Button>
        </div>
        {motivoDialog}
        {aprovarDialog}
      </>
    );
  }

  if (situacaoOtimista === "aguardando_diretoria") {
    return null;
  }

  if (situacaoOtimista === "aguardando_rh" && isCoordenadorRH) {
    return (
      <>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            onClick={() => setAprovarAcao("rh")}
            className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-700"
          >
            <CheckCircle2 className="size-3.5" />
            Aprovar
          </Button>
          <Button size="sm" variant="destructive" onClick={() => abrirMotivoDialog("rejeitar_rh")}>
            <XCircle className="size-3.5" />
            Rejeitar
          </Button>
        </div>
        {motivoDialog}
        {aprovarDialog}
      </>
    );
  }

  if (situacaoOtimista === "aguardando_rh") {
    return null;
  }

  const vagaFinalizada = situacaoOtimista === "cancelado" || situacaoOtimista === "rejeitado";

  if (variant === "card" && somenteLeitura) {
    return (
      <p className="text-xs text-muted-foreground">
        Recrutador(a): {recrutadorNome ?? "Ninguém ainda"}
      </p>
    );
  }

  if (somenteLeitura) {
    return null;
  }

  if (variant === "buttons") {
    return (
      <>
        <div className="flex flex-wrap items-center gap-1.5">
          {!vagaFinalizada && (
            <>
              {situacaoOtimista !== "fechado" ? (
                <Button
                  size="sm"
                  onClick={abrirFecharDialog}
                  className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-700"
                >
                  <CheckCircle2 className="size-3.5" />
                  Fechar
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => alterar("em_aberto")}
                  disabled={isPending}
                  className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  <PlayCircle className="size-3.5" />
                  Reabrir
                </Button>
              )}

              <Button
                size="sm"
                onClick={alternarSuspensao}
                disabled={isPending}
                className={
                  suspensaOtimista
                    ? "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700"
                    : "bg-amber-500 text-white hover:bg-amber-600 dark:bg-amber-500 dark:hover:bg-amber-600"
                }
              >
                {suspensaOtimista ? <PlayCircle className="size-3.5" /> : <PauseCircle className="size-3.5" />}
                {suspensaOtimista ? "Reativar" : "Suspender"}
              </Button>
            </>
          )}

          {!vagaFinalizada && (
            <Button
              size="sm"
              onClick={() => abrirMotivoDialog("cancelar")}
              className="bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-700"
            >
              <XCircle className="size-3.5" />
              Cancelar
            </Button>
          )}

          {!isAdmin && situacaoOtimista === "em_aberto" && recrutadorIdOtimista === null && (
            <Button size="sm" variant="outline" onClick={assumir} disabled={isPending}>
              <UserCheck className="size-3.5" />
              Assumir vaga
            </Button>
          )}
          {!isAdmin && situacaoOtimista === "em_aberto" && recrutadorIdOtimista === currentUserId && (
            <Button size="sm" variant="outline" onClick={liberar} disabled={isPending}>
              <UserX className="size-3.5" />
              Liberar vaga
            </Button>
          )}
        </div>
        {motivoDialog}
        {fecharDialog}
      </>
    );
  }

  if (variant === "card") {
    const podeAssumir = !isAdmin && situacaoOtimista === "em_aberto" && recrutadorIdOtimista === null;
    const podeLiberar =
      !isAdmin && situacaoOtimista === "em_aberto" && recrutadorIdOtimista === currentUserId;

    return (
      <>
        <div className="flex flex-col gap-2">
          {podeAssumir ? (
            <Button
              variant="link"
              size="sm"
              className="h-auto justify-start p-0 text-xs"
              onClick={assumir}
              disabled={isPending}
            >
              Assumir vaga →
            </Button>
          ) : podeLiberar ? (
            <p className="text-xs text-muted-foreground">
              Você está com esta vaga ·{" "}
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs"
                onClick={liberar}
                disabled={isPending}
              >
                Liberar
              </Button>
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Recrutador(a): {recrutadorNome ?? "Ninguém ainda"}
            </p>
          )}

          {!vagaFinalizada && (
            <div className="flex items-center gap-1.5">
              {situacaoOtimista !== "fechado" ? (
                <Button
                  size="sm"
                  onClick={abrirFecharDialog}
                  className="bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-700"
                >
                  <CheckCircle2 className="size-3.5" />
                  Fechar
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => alterar("em_aberto")}
                  disabled={isPending}
                  className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  <PlayCircle className="size-3.5" />
                  Reabrir
                </Button>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button variant="ghost" size="icon-sm">
                      <MoreHorizontal className="size-4" />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={alternarSuspensao}>
                    {suspensaOtimista ? "Reativar (remover suspensão)" : "Suspender vaga"}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => abrirMotivoDialog("cancelar")}
                  >
                    Cancelar vaga
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>
        {motivoDialog}
        {fecharDialog}
      </>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="size-4" />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          {!vagaFinalizada && (
            <>
              {situacaoOtimista !== "fechado" && (
                <DropdownMenuItem onClick={abrirFecharDialog}>Marcar como fechada</DropdownMenuItem>
              )}
              {situacaoOtimista !== "em_aberto" && (
                <DropdownMenuItem onClick={() => alterar("em_aberto")}>
                  Reabrir vaga
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={alternarSuspensao}>
                {suspensaOtimista ? "Reativar (remover suspensão)" : "Suspender vaga"}
              </DropdownMenuItem>
            </>
          )}
          {!isAdmin && situacaoOtimista === "em_aberto" && recrutadorIdOtimista === null && (
            <DropdownMenuItem onClick={assumir}>Assumir vaga</DropdownMenuItem>
          )}
          {!isAdmin && situacaoOtimista === "em_aberto" && recrutadorIdOtimista === currentUserId && (
            <DropdownMenuItem onClick={liberar}>Liberar vaga</DropdownMenuItem>
          )}
          {!vagaFinalizada && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => abrirMotivoDialog("cancelar")}>
                Cancelar vaga
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {motivoDialog}
      {fecharDialog}
    </>
  );
}
