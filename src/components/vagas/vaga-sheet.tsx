"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Briefcase,
  Building2,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  FileText,
  Gauge,
  Hash,
  Pencil,
  RefreshCw,
  Tags,
  User,
  UserCheck,
  XCircle,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  MOTIVO_VAGA_LABEL,
  SITUACAO_BADGE_VARIANT,
  SITUACAO_VAGA_LABEL,
  STATUS_SLA_BADGE_VARIANT,
  STATUS_SLA_LABEL,
} from "@/lib/constants";
import { VagaForm } from "./vaga-form";
import { VagaRowActions } from "./vaga-row-actions";
import { VagaHistorico, type HistoricoItem } from "./vaga-historico";
import { AlertaExperiencia, AvisoAdmissaoFaltante } from "./alerta-experiencia";
import { atualizarStatusExperiencia, getHistoricoVaga } from "@/lib/actions/vagas";
import { useRealtimeTable } from "@/hooks/use-realtime-table";
import { foiAtualizacaoLocal, marcarAtualizacaoLocal } from "@/lib/realtime-self-update";
import type { VagaFormValues } from "@/lib/validators/vaga";
import type { VagaDetalhada } from "@/lib/data/vagas";
import type { StatusExperiencia } from "@/types/database";

type Opcao = { id: string; nome: string };
type ColaboradorOpcao = {
  id: string;
  nome: string;
  unidade_id: string | null;
  eh_gestor: boolean;
};
type Mode = "view" | "edit" | "create";
function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      <path d="M16.004 3C9.096 3 3.5 8.596 3.5 15.504c0 2.49.73 4.806 1.986 6.75L3 29l6.9-2.436a12.46 12.46 0 0 0 6.104 1.596h.005C22.917 28.16 28.5 22.564 28.5 15.656 28.5 8.748 22.912 3 16.004 3zm0 22.86h-.004a10.36 10.36 0 0 1-5.282-1.447l-.379-.225-3.924 1.386 1.398-3.823-.247-.393a10.32 10.32 0 0 1-1.596-5.513c0-5.706 4.646-10.352 10.356-10.352 2.766 0 5.364 1.078 7.32 3.036a10.28 10.28 0 0 1 3.03 7.328c0 5.706-4.645 10.353-10.672 10.353zm5.886-7.754c-.322-.161-1.906-.941-2.202-1.049-.295-.108-.51-.161-.725.161-.215.322-.833 1.048-1.021 1.263-.188.215-.376.242-.698.081-.322-.161-1.36-.501-2.59-1.598-.957-.854-1.603-1.909-1.791-2.231-.188-.322-.02-.496.141-.656.145-.145.322-.376.483-.564.161-.188.215-.322.322-.537.107-.215.054-.403-.027-.564-.08-.161-.725-1.747-.993-2.392-.262-.63-.528-.545-.725-.555-.188-.01-.403-.012-.618-.012s-.564.08-.86.403c-.295.322-1.127 1.102-1.127 2.688 0 1.586 1.154 3.118 1.315 3.333.161.215 2.272 3.469 5.503 4.864.769.332 1.369.53 1.837.679.772.246 1.474.211 2.03.128.619-.092 1.906-.78 2.174-1.533.268-.753.268-1.398.188-1.533-.08-.134-.295-.215-.618-.376z" />
    </svg>
  );
}

function formatarData(data: string | null) {
  if (!data) return "—";
  return new Date(data + "T00:00:00").toLocaleDateString("pt-BR");
}

function Campo({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      {Icon && <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">{label}</span>
        <div className="text-sm font-medium">{children}</div>
      </div>
    </div>
  );
}

function SecaoCard({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {titulo}
      </h3>
      <Card className="[--card-spacing:--spacing(5)]">
        <CardContent>{children}</CardContent>
      </Card>
    </div>
  );
}

function vagaParaFormValues(vaga: VagaDetalhada): Partial<VagaFormValues> {
  return {
    unidade_id: vaga.unidade_id,
    cargo_id: vaga.cargo_id,
    setor_id: vaga.setor_id,
    horario_trabalho_id: vaga.horario_trabalho_id ?? "",
    gestor_id: vaga.gestor_id ?? "",
    motivo: vaga.motivo,
    colaborador_substituido: vaga.colaborador_substituido ?? "",
    justificativa: vaga.justificativa ?? "",
    data_abertura: vaga.data_abertura,
    sla_dias: vaga.sla_dias,
    numero_senior: vaga.numero_senior ?? "",
    candidato_aprovado: vaga.candidato_aprovado ?? "",
    data_fechamento: vaga.data_fechamento ?? "",
    data_admissao: vaga.data_admissao ?? "",
    observacoes: vaga.observacoes ?? "",
  };
}

function PeriodoExperiencia({
  vagaId,
  periodo,
  data,
  status,
  somenteLeitura,
}: {
  vagaId: string;
  periodo: 1 | 2;
  data: string | null;
  status: StatusExperiencia;
  somenteLeitura: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [statusOtimista, setStatusOtimista] = useOptimistic(status);

  function marcar(novoStatus: "aprovado" | "reprovado") {
    startTransition(async () => {
      marcarAtualizacaoLocal(vagaId);
      setStatusOtimista(novoStatus);
      const result = await atualizarStatusExperiencia(vagaId, periodo, novoStatus);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(
        novoStatus === "aprovado" ? "Período de experiência aprovado" : "Período de experiência reprovado"
      );
      router.refresh();
    });
  }

  return (
    <>
      <AlertaExperiencia data={data} status={statusOtimista} />
      {!somenteLeitura && data && statusOtimista === "pendente" && (
        <div className="flex items-center gap-1">
          <Button
            size="icon"
            variant="ghost"
            className="size-6 text-emerald-600 hover:bg-emerald-600/10 hover:text-emerald-600 dark:text-emerald-500"
            title="Aprovar período"
            disabled={isPending}
            onClick={() => marcar("aprovado")}
          >
            <CheckCircle2 className="size-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-6 text-red-600 hover:bg-red-600/10 hover:text-red-600 dark:text-red-500"
            title="Reprovar período"
            disabled={isPending}
            onClick={() => marcar("reprovado")}
          >
            <XCircle className="size-4" />
          </Button>
        </div>
      )}
    </>
  );
}

export function VagaSheet({
  unidades,
  cargos,
  setores,
  horariosTrabalho,
  colaboradores,
  cargoSetorMap,
  vaga = null,
  mode: modeProp,
  trigger,
  open: openProp,
  onOpenChange: onOpenChangeProp,
  somenteLeitura = false,
  isGestor = false,
  isAdmin = false,
  isGerenteDaUnidade = false,
  isCoordenadorRH = false,
  onEditarSolicitacao,
  currentUserId,
}: {
  unidades: Opcao[];
  cargos: Opcao[];
  setores: Opcao[];
  horariosTrabalho: Opcao[];
  colaboradores: ColaboradorOpcao[];
  cargoSetorMap: Record<string, string[]>;
  vaga?: VagaDetalhada | null;
  mode?: Mode;
  trigger?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  somenteLeitura?: boolean;
  isGestor?: boolean;
  isAdmin?: boolean;
  isGerenteDaUnidade?: boolean;
  isCoordenadorRH?: boolean;
  onEditarSolicitacao?: () => void;
  currentUserId?: string;
}) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = onOpenChangeProp ?? setInternalOpen;

  const initialMode: Mode = modeProp ?? (vaga ? "view" : "create");
  const [mode, setMode] = useState<Mode>(initialMode);
  const [formDirty, setFormDirty] = useState(false);
  const [confirmarFechar, setConfirmarFechar] = useState(false);
  const [historico, setHistorico] = useState<HistoricoItem[]>([]);
  const [atualizadaPorOutro, setAtualizadaPorOutro] = useState(false);

  useEffect(() => {
    if (open) setMode(initialMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, vaga?.id, modeProp]);

  useEffect(() => {
    setAtualizadaPorOutro(false);
  }, [open, vaga?.id]);

  useRealtimeTable({
    table: "vagas",
    event: "UPDATE",
    enabled: open && mode !== "create" && !!vaga?.id,
    onChange: (payload) => {
      if (
        payload.new &&
        "id" in payload.new &&
        vaga &&
        payload.new.id === vaga.id &&
        !foiAtualizacaoLocal(vaga.id)
      ) {
        setAtualizadaPorOutro(true);
      }
    },
  });

  useEffect(() => {
    if (open && mode === "view" && vaga) {
      getHistoricoVaga(vaga.id).then((result) => {
        setHistorico((result.data as unknown as HistoricoItem[]) ?? []);
      });
    }
  }, [open, mode, vaga]);

  useEffect(() => {
    if (!open) setFormDirty(false);
  }, [open]);

  if (mode !== "create" && !vaga) return null;

  const titulo =
    mode === "create" ? "Nova vaga" : mode === "edit" ? "Editar vaga" : `Vaga Nº ${vaga?.numero}`;

  const draftKey =
    mode === "create" ? "vaga-draft-create" : mode === "edit" && vaga ? `vaga-draft-edit-${vaga.id}` : undefined;

  function handleOpenChange(
    nextOpen: boolean,
    eventDetails?: { cancel: () => void }
  ) {
    if (!nextOpen && mode !== "view" && formDirty) {
      eventDetails?.cancel();
      setConfirmarFechar(true);
      return;
    }
    setOpen(nextOpen);
  }

  function compartilharWhatsApp() {
    if (!vaga) return;
    const linhas = [
      `*Vaga Nº ${vaga.numero}*`,
      `${vaga.cargo_nome} · ${vaga.unidade_nome}`,
      `Setor: ${vaga.setor_nome}`,
      `Situação: ${SITUACAO_VAGA_LABEL[vaga.situacao]}`,
      `Motivo: ${MOTIVO_VAGA_LABEL[vaga.motivo]}`,
      `Gestor solicitante: ${vaga.gestor_nome}`,
    ];
    if (vaga.recrutador_nome) {
      linhas.push(`Recrutador: ${vaga.recrutador_nome}`);
    }
    linhas.push(`Abertura: ${formatarData(vaga.data_abertura)}`);
    if (vaga.previsao_fechamento) {
      linhas.push(`Previsão de fechamento: ${formatarData(vaga.previsao_fechamento)}`);
    }
    if (vaga.status_sla) {
      linhas.push(`SLA: ${STATUS_SLA_LABEL[vaga.status_sla]}`);
    }
    if (vaga.candidato_aprovado) {
      linhas.push(`Candidato aprovado: ${vaga.candidato_aprovado}`);
    }
    linhas.push("", `${window.location.origin}/vagas?vaga=${vaga.id}`);
    const url = `https://wa.me/?text=${encodeURIComponent(linhas.join("\n"))}`;
    window.open(url, "_blank");
  }

  return (
    <>
      <AlertDialog open={confirmarFechar} onOpenChange={setConfirmarFechar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Fechar sem salvar?</AlertDialogTitle>
            <AlertDialogDescription>
              Você tem alterações não salvas nesta vaga. Seus dados ficam guardados como
              rascunho e podem ser recuperados na próxima vez que abrir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => setOpen(false)}
            >
              Fechar mesmo assim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Sheet open={open} onOpenChange={handleOpenChange}>
      {trigger && <SheetTrigger render={trigger} />}
      <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-[34rem]">
        <SheetHeader className="gap-2 px-6 pt-5 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle className="text-lg">{titulo}</SheetTitle>
            {mode === "view" && vaga && (
              <Button
                size="icon"
                variant="ghost"
                className="size-7 text-[#25D366] hover:bg-[#25D366]/10 hover:text-[#25D366]"
                title="Compartilhar no WhatsApp"
                onClick={compartilharWhatsApp}
              >
                <WhatsAppIcon className="size-4" />
              </Button>
            )}
            {mode === "view" && vaga && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  variant="outline"
                  className={cn("border", SITUACAO_BADGE_VARIANT[vaga.situacao])}
                >
                  {SITUACAO_VAGA_LABEL[vaga.situacao]}
                </Badge>
                {vaga.status_sla && (
                  <Badge
                    variant="outline"
                    className={cn("border", STATUS_SLA_BADGE_VARIANT[vaga.status_sla])}
                  >
                    {STATUS_SLA_LABEL[vaga.status_sla]}
                  </Badge>
                )}
                {vaga.suspensa && vaga.status_sla !== "suspenso" && (
                  <Badge
                    variant="outline"
                    className="border bg-amber-500 text-white border-amber-500 dark:bg-amber-500 dark:border-amber-500"
                  >
                    Suspensa
                  </Badge>
                )}
              </div>
            )}
          </div>
          {mode === "view" && vaga && (
            <SheetDescription>
              {vaga.cargo_nome} · {vaga.unidade_nome}
            </SheetDescription>
          )}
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

        {mode === "view" && vaga ? (
          <>
            <Tabs defaultValue="detalhes" className="flex-1 gap-0">
              <div className="px-6">
                <TabsList className="w-full">
                  <TabsTrigger value="detalhes" className="flex-1">
                    Detalhes
                  </TabsTrigger>
                  <TabsTrigger value="historico" className="flex-1">
                    Histórico
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="detalhes" className="flex flex-col gap-8 px-6 pt-4 pb-2">
              <SecaoCard titulo="Informações gerais">
                <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:gap-x-6">
                  <Campo label="Unidade" icon={Building2}>
                    {vaga.unidade_nome}
                  </Campo>
                  <Campo label="Cargo" icon={Briefcase}>
                    {vaga.cargo_nome}
                  </Campo>
                  <Campo label="Setor" icon={Tags}>
                    {vaga.setor_nome}
                  </Campo>
                  <Campo label="Motivo" icon={FileText}>
                    {MOTIVO_VAGA_LABEL[vaga.motivo]}
                  </Campo>
                  {vaga.motivo === "substituicao" && (
                    <Campo label="Colaborador(a) substituído(a)" icon={User}>
                      {vaga.colaborador_substituido ?? "—"}
                    </Campo>
                  )}
                  <Campo label="Horário de trabalho" icon={Clock}>
                    {vaga.horario_trabalho_nome ?? "—"}
                  </Campo>
                  <Campo label="Gestor solicitante" icon={User}>
                    {vaga.gestor_nome ?? "—"}
                  </Campo>
                  <Campo label="Nº Senior" icon={Hash}>
                    {vaga.numero_senior ?? "—"}
                  </Campo>
                  <Campo label="Recrutador(a)" icon={UserCheck}>
                    {vaga.recrutador_nome ?? "—"}
                  </Campo>
                  <Campo label="Abertura" icon={Calendar}>
                    {formatarData(vaga.data_abertura)}
                  </Campo>
                  <Campo label="Previsão de fechamento" icon={CalendarCheck2}>
                    {formatarData(vaga.previsao_fechamento)}
                  </Campo>
                  <Campo label="Dias em aberto" icon={Clock}>
                    {vaga.dias_em_aberto === null ? "—" : `${vaga.dias_em_aberto} dias`}
                  </Campo>
                  <Campo label="SLA (dias)" icon={Gauge}>
                    {vaga.sla_dias}
                  </Campo>
                </div>
              </SecaoCard>

              {(vaga.justificativa || vaga.observacoes) && (
                <SecaoCard titulo="Descrição e observações">
                  <div className="flex flex-col gap-4">
                    {vaga.justificativa && (
                      <div className="flex flex-col gap-1">
                        <span className="text-xs text-muted-foreground">Justificativa</span>
                        <p className="text-sm whitespace-pre-wrap">{vaga.justificativa}</p>
                      </div>
                    )}
                    {vaga.justificativa && vaga.observacoes && (
                      <div className="h-px bg-border" />
                    )}
                    {vaga.observacoes && (
                      <div className="flex flex-col gap-1">
                        <span className="text-xs text-muted-foreground">Observações</span>
                        <p className="text-sm whitespace-pre-wrap">{vaga.observacoes}</p>
                      </div>
                    )}
                  </div>
                </SecaoCard>
              )}

              {(vaga.candidato_aprovado || vaga.data_fechamento || vaga.data_admissao) && (
                <SecaoCard titulo="Fechamento">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:gap-x-6">
                    <Campo label="Candidato(a) aprovado(a)" icon={User}>
                      {vaga.candidato_aprovado ?? "—"}
                    </Campo>
                    <Campo label="Data de fechamento" icon={Calendar}>
                      {formatarData(vaga.data_fechamento)}
                    </Campo>
                    <Campo label="Data de admissão" icon={Calendar}>
                      <div className="flex flex-wrap items-center gap-2">
                        {formatarData(vaga.data_admissao)}
                        {vaga.situacao === "fechado" && !vaga.data_admissao && (
                          <AvisoAdmissaoFaltante />
                        )}
                      </div>
                    </Campo>
                    <Campo label="1º período de experiência" icon={CalendarCheck2}>
                      <div className="flex flex-wrap items-center gap-2">
                        {formatarData(vaga.periodo_experiencia_1)}
                        {vaga.situacao !== "cancelado" && (
                          <PeriodoExperiencia
                            vagaId={vaga.id}
                            periodo={1}
                            data={vaga.periodo_experiencia_1}
                            status={vaga.experiencia_1_status}
                            somenteLeitura={somenteLeitura}
                          />
                        )}
                      </div>
                    </Campo>
                    <Campo label="2º período de experiência" icon={CalendarCheck2}>
                      <div className="flex flex-wrap items-center gap-2">
                        {vaga.experiencia_1_status === "reprovado" ? (
                          <span className="text-sm text-muted-foreground">
                            Não se aplica (reprovado no 1º período)
                          </span>
                        ) : (
                          <>
                            {formatarData(vaga.periodo_experiencia_2)}
                            {vaga.situacao !== "cancelado" && (
                              <PeriodoExperiencia
                                vagaId={vaga.id}
                                periodo={2}
                                data={vaga.periodo_experiencia_2}
                                status={vaga.experiencia_2_status}
                                somenteLeitura={somenteLeitura}
                              />
                            )}
                          </>
                        )}
                      </div>
                    </Campo>
                  </div>
                </SecaoCard>
              )}

              {vaga.suspensa && vaga.motivo_suspensao && (
                <SecaoCard titulo="Motivo da suspensão">
                  <p className="text-sm whitespace-pre-wrap">{vaga.motivo_suspensao}</p>
                </SecaoCard>
              )}

              {vaga.data_cancelamento && (
                <SecaoCard titulo="Cancelamento">
                  <Campo label="Data de cancelamento" icon={Calendar}>
                    {formatarData(vaga.data_cancelamento)}
                  </Campo>
                </SecaoCard>
              )}
              </TabsContent>

              <TabsContent value="historico" className="flex flex-col gap-8 px-6 pt-4 pb-2">
                <VagaHistorico historico={historico} />
              </TabsContent>
            </Tabs>

            {!somenteLeitura && (
              <SheetFooter className="flex-row flex-wrap items-center justify-between gap-2 px-6 py-4">
                <VagaRowActions
                  vagaId={vaga.id}
                  situacao={vaga.situacao}
                  suspensa={vaga.suspensa}
                  variant="buttons"
                  recrutadorId={vaga.recrutador_id}
                  currentUserId={currentUserId}
                />
                <Button variant="outline" size="sm" onClick={() => setMode("edit")}>
                  <Pencil className="size-4" />
                  Editar
                </Button>
              </SheetFooter>
            )}

            {somenteLeitura && (
              <SheetFooter className="flex-row justify-end gap-2 px-6 py-4">
                {isGestor && onEditarSolicitacao && vaga.situacao === "pendente_gerente" && (
                  <Button variant="outline" size="sm" onClick={onEditarSolicitacao}>
                    <Pencil className="size-4" />
                    Editar solicitação
                  </Button>
                )}
                <VagaRowActions
                  vagaId={vaga.id}
                  situacao={vaga.situacao}
                  suspensa={vaga.suspensa}
                  variant="buttons"
                  isGestor={isGestor}
                  isAdmin={isAdmin}
                  isGerenteDaUnidade={isGerenteDaUnidade}
                  isCoordenadorRH={isCoordenadorRH}
                  somenteLeitura
                  currentUserId={currentUserId}
                />
              </SheetFooter>
            )}
          </>
        ) : (
          <div className="px-4 pb-4">
            <VagaForm
              unidades={unidades}
              cargos={cargos}
              setores={setores}
              horariosTrabalho={horariosTrabalho}
              colaboradores={colaboradores}
              cargoSetorMap={cargoSetorMap}
              vagaId={mode === "edit" ? vaga?.id : undefined}
              defaultValues={vaga ? vagaParaFormValues(vaga) : undefined}
              draftKey={draftKey}
              onDirtyChange={setFormDirty}
              onSuccess={() => setOpen(false)}
              camposBloqueados={mode === "edit" && vaga?.origem_solicitacao === true}
            />
          </div>
        )}
      </SheetContent>
      </Sheet>
    </>
  );
}
