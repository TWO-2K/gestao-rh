"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  MOTIVO_VAGA_LABEL,
  SITUACAO_BADGE_VARIANT,
  SITUACAO_VAGA_LABEL,
  STATUS_SLA_BADGE_VARIANT,
  STATUS_SLA_LABEL,
} from "@/lib/constants";
import { VagaSheet } from "./vaga-sheet";
import { SolicitarVagaSheet } from "./solicitar-vaga-sheet";
import { AlertaExperiencia, AvisoAdmissaoFaltante, periodoExperienciaAtivo } from "./alerta-experiencia";
import type { VagaDetalhada } from "@/lib/data/vagas";

type Opcao = { id: string; nome: string };
type ColaboradorOpcao = {
  id: string;
  nome: string;
  unidade_id: string | null;
  eh_gestor: boolean;
};
type Mode = "view" | "edit";

function formatarData(data: string | null) {
  if (!data) return "—";
  return new Date(data + "T00:00:00").toLocaleDateString("pt-BR");
}

export function VagasTable({
  vagas,
  unidades,
  cargos,
  setores,
  horariosTrabalho,
  colaboradores,
  cargoSetorMap,
  somenteLeitura = false,
  isGestor = false,
  isAdmin = false,
  isCoordenadorRH = false,
  currentUserId,
  unidadesGerente = [],
  vagaFocoId,
  vagaFoco,
  compactMobile = false,
}: {
  vagas: VagaDetalhada[];
  unidades: Opcao[];
  cargos: Opcao[];
  setores: Opcao[];
  horariosTrabalho: Opcao[];
  colaboradores: ColaboradorOpcao[];
  cargoSetorMap: Record<string, string[]>;
  somenteLeitura?: boolean;
  isGestor?: boolean;
  isAdmin?: boolean;
  isCoordenadorRH?: boolean;
  currentUserId?: string;
  unidadesGerente?: string[];
  vagaFocoId?: string;
  vagaFoco?: VagaDetalhada | null;
  compactMobile?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [vagaSelecionadaId, setVagaSelecionadaId] = useState<string | null>(null);
  const [modo, setModo] = useState<Mode>("view");
  const [sheetAberto, setSheetAberto] = useState(false);
  const [vagaParaEditarId, setVagaParaEditarId] = useState<string | null>(null);
  const [editarAberto, setEditarAberto] = useState(false);

  // Deriva a vaga selecionada sempre da lista viva (em vez de um snapshot
  // congelado no clique), para refletir updates em tempo real enquanto o
  // sheet está aberto.
  const vagaSelecionada = useMemo(
    () =>
      vagas.find((v) => v.id === vagaSelecionadaId) ??
      (vagaFoco && vagaFoco.id === vagaSelecionadaId ? vagaFoco : null),
    [vagas, vagaSelecionadaId, vagaFoco],
  );
  const vagaParaEditar = useMemo(
    () => vagas.find((v) => v.id === vagaParaEditarId) ?? null,
    [vagas, vagaParaEditarId],
  );

  function abrir(vaga: VagaDetalhada, mode: Mode) {
    setVagaSelecionadaId(vaga.id);
    setModo(somenteLeitura ? "view" : mode);
    setSheetAberto(true);
  }

  useEffect(() => {
    if (!vagaFocoId) return;
    if (vagaFoco) {
      abrir(vagaFoco, "view");
    } else {
      toast.error("Vaga não encontrada ou você não tem acesso a ela.");
    }
    const novosParams = new URLSearchParams(searchParams.toString());
    novosParams.delete("vaga");
    router.replace(`?${novosParams.toString()}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vagaFocoId]);

  function abrirEdicaoGestor(vaga: VagaDetalhada) {
    setVagaParaEditarId(vaga.id);
    setEditarAberto(true);
  }

  function fecharEdicaoGestor(open: boolean) {
    setEditarAberto(open);
    if (!open && vagaParaEditarId) {
      setVagaSelecionadaId(vagaParaEditarId);
      setModo("view");
      setSheetAberto(true);
    }
  }

  if (vagas.length === 0) {
    return (
      <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">
        Nenhuma vaga encontrada com os filtros atuais.
        <VagaSheet
          vaga={vagaSelecionada}
          mode={modo}
          unidades={unidades}
          cargos={cargos}
          setores={setores}
          horariosTrabalho={horariosTrabalho}
          colaboradores={colaboradores}
          cargoSetorMap={cargoSetorMap}
          open={sheetAberto}
          onOpenChange={setSheetAberto}
          somenteLeitura={somenteLeitura}
          isGestor={isGestor}
          isAdmin={isAdmin}
          isGerenteDaUnidade={!!vagaSelecionada && unidadesGerente.includes(vagaSelecionada.unidade_id)}
          isCoordenadorRH={isCoordenadorRH}
          currentUserId={currentUserId}
        />
      </div>
    );
  }

  return (
    <>
    {compactMobile && (
      <div className="flex flex-col gap-2 md:hidden">
        {vagas.map((vaga) => (
          <button
            key={vaga.id}
            type="button"
            className="flex w-full flex-col gap-2 rounded-md border bg-card p-3 text-left transition-colors hover:bg-muted/50"
            onClick={() => abrir(vaga, "view")}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{vaga.cargo_nome}</p>
                <p className="truncate text-xs text-muted-foreground">{vaga.unidade_nome}</p>
              </div>
              <Badge
                variant="outline"
                className={cn("shrink-0 border", SITUACAO_BADGE_VARIANT[vaga.situacao])}
              >
                {SITUACAO_VAGA_LABEL[vaga.situacao]}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Vaga nº {vaga.numero} · {MOTIVO_VAGA_LABEL[vaga.motivo]}</span>
              <span className="shrink-0">Ver detalhes</span>
            </div>
          </button>
        ))}
      </div>
    )}
    <div className={cn("overflow-x-auto rounded-md border bg-card", compactMobile && "hidden md:block")}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nº</TableHead>
            <TableHead>Unidade</TableHead>
            <TableHead>Cargo</TableHead>
            <TableHead className="hidden lg:table-cell">Setor</TableHead>
            {!isGestor && <TableHead>Recrutador</TableHead>}
            <TableHead>Motivo</TableHead>
            <TableHead className="hidden md:table-cell">Abertura</TableHead>
            <TableHead className="hidden md:table-cell">Previsão</TableHead>
            <TableHead className="hidden md:table-cell">Dias em aberto</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead className="hidden md:table-cell">SLA</TableHead>
            {!isGestor && (
              <>
                <TableHead className="hidden lg:table-cell">Experiência</TableHead>
                <TableHead>Candidato(a)</TableHead>
              </>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {vagas.map((vaga) => (
            <TableRow
              key={vaga.id}
              className="cursor-pointer"
              onClick={() => abrir(vaga, "view")}
            >
              <TableCell className="font-medium">{vaga.numero}</TableCell>
              <TableCell>{vaga.unidade_nome}</TableCell>
              <TableCell>
                <span className="block max-w-[180px] truncate" title={vaga.cargo_nome}>
                  {vaga.cargo_nome}
                </span>
              </TableCell>
              <TableCell className="hidden lg:table-cell">{vaga.setor_nome}</TableCell>
              {!isGestor && <TableCell>{vaga.recrutador_nome ?? "—"}</TableCell>}
              <TableCell>{MOTIVO_VAGA_LABEL[vaga.motivo]}</TableCell>
              <TableCell className="hidden md:table-cell">{formatarData(vaga.data_abertura)}</TableCell>
              <TableCell className="hidden md:table-cell">{formatarData(vaga.previsao_fechamento)}</TableCell>
              <TableCell className="hidden md:table-cell">
                {vaga.dias_em_aberto === null ? "—" : `${vaga.dias_em_aberto} dias`}
              </TableCell>
              <TableCell>
                <Badge
                  variant="outline"
                  className={cn("border", SITUACAO_BADGE_VARIANT[vaga.situacao])}
                >
                  {SITUACAO_VAGA_LABEL[vaga.situacao]}
                </Badge>
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <div className="flex flex-wrap items-center gap-1.5">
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
              </TableCell>
              {!isGestor && (
                <>
                  <TableCell className="hidden lg:table-cell">
                    {vaga.situacao === "fechado" && !vaga.data_admissao ? (
                      <AvisoAdmissaoFaltante />
                    ) : (
                      vaga.situacao !== "cancelado" && (
                        <AlertaExperiencia {...periodoExperienciaAtivo(vaga)} />
                      )
                    )}
                  </TableCell>
                  <TableCell>{vaga.candidato_aprovado ?? "—"}</TableCell>
                </>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <VagaSheet
        vaga={vagaSelecionada}
        mode={modo}
        unidades={unidades}
        cargos={cargos}
        setores={setores}
        horariosTrabalho={horariosTrabalho}
        colaboradores={colaboradores}
        cargoSetorMap={cargoSetorMap}
        open={sheetAberto}
        onOpenChange={setSheetAberto}
        somenteLeitura={somenteLeitura}
        isGestor={isGestor}
        isAdmin={isAdmin}
        isGerenteDaUnidade={!!vagaSelecionada && unidadesGerente.includes(vagaSelecionada.unidade_id)}
        isCoordenadorRH={isCoordenadorRH}
        currentUserId={currentUserId}
        onEditarSolicitacao={
          isGestor && vagaSelecionada
            ? () => {
                setSheetAberto(false);
                abrirEdicaoGestor(vagaSelecionada);
              }
            : undefined
        }
      />
      {isGestor && (
        <SolicitarVagaSheet
          cargos={cargos}
          setores={setores}
          horariosTrabalho={horariosTrabalho}
          cargoSetorMap={cargoSetorMap}
          vagaId={vagaParaEditar?.id}
          defaultValues={
            vagaParaEditar
              ? {
                  cargo_id: vagaParaEditar.cargo_id,
                  setor_id: vagaParaEditar.setor_id,
                  motivo: vagaParaEditar.motivo,
                  colaborador_substituido: vagaParaEditar.colaborador_substituido ?? "",
                  horario_trabalho_id: vagaParaEditar.horario_trabalho_id ?? "",
                  justificativa: vagaParaEditar.justificativa ?? "",
                }
              : undefined
          }
          open={editarAberto}
          onOpenChange={fecharEdicaoGestor}
        />
      )}
    </div>
    </>
  );
}
