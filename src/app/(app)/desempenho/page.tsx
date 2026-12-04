import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { getCurrentProfile } from "@/lib/data/profile";
import { getRecrutadores } from "@/lib/data/lookups";
import type { MetricasRecrutadorFiltro } from "@/lib/data/dashboard-recrutador";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DashboardRecrutadorFiltros } from "@/components/dashboard/dashboard-recrutador-filtros";
import { DesempenhoConteudo, DesempenhoConteudoSkeleton } from "@/components/desempenho/desempenho-conteudo";

export default async function DesempenhoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (
    profile.papel === "gestor" ||
    profile.papel === "diretoria" ||
    profile.papel === "gerente"
  ) {
    redirect("/vagas");
  }

  const isAdmin = profile.papel === "admin" || profile.papel === "coordenador_rh";
  const isRecrutador = !isAdmin;

  const recrutadores = isAdmin ? await getRecrutadores() : [];
  const recrutadorIdValido =
    isAdmin && params.recrutador_id && recrutadores.some((r) => r.id === params.recrutador_id)
      ? params.recrutador_id
      : undefined;
  const recrutadorId = isRecrutador ? profile.colaborador_id ?? undefined : recrutadorIdValido;
  const recrutadorSemColaborador = isRecrutador && !profile.colaborador_id;

  const filtro: MetricasRecrutadorFiltro = {
    data_abertura_de: params.data_abertura_de,
    data_abertura_ate: params.data_abertura_ate,
  };

  const nomeExibido = isRecrutador
    ? profile.nome
    : recrutadores.find((r) => r.id === recrutadorId)?.nome;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">Desempenho</h1>
          <p className="text-sm text-muted-foreground">
            {isRecrutador
              ? "Seu desempenho como recrutador."
              : nomeExibido
                ? `Desempenho de ${nomeExibido}.`
                : "Selecione um recrutador para ver as métricas."}
          </p>
        </div>
      </div>

      <DashboardRecrutadorFiltros recrutadores={recrutadores} isAdmin={isAdmin} />

      {recrutadorSemColaborador ? (
        <Alert>
          <Users className="size-4" />
          <AlertTitle>Usuário sem colaborador vinculado</AlertTitle>
          <AlertDescription>
            Seu usuário não está vinculado a um colaborador, então não é possível calcular
            suas métricas. Fale com um administrador.
          </AlertDescription>
        </Alert>
      ) : !recrutadorId && isAdmin ? (
        <Alert>
          <Users className="size-4" />
          <AlertTitle>Nenhum recrutador selecionado</AlertTitle>
          <AlertDescription>
            Escolha um recrutador no filtro acima para ver as métricas de desempenho.
          </AlertDescription>
        </Alert>
      ) : (
        <Suspense key={recrutadorId} fallback={<DesempenhoConteudoSkeleton />}>
          <DesempenhoConteudo recrutadorId={recrutadorId!} filtro={filtro} />
        </Suspense>
      )}
    </div>
  );
}
