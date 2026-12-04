import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/data/profile";
import { getVagaPorId, getVagas, type VagasFiltro } from "@/lib/data/vagas";
import {
  getCargoSetorMap,
  getCargos,
  getColaboradores,
  getHorariosTrabalho,
  getRecrutadores,
  getSetores,
  getUnidades,
  getUnidadesDoProfile,
} from "@/lib/data/lookups";
import { VagasFiltros } from "@/components/vagas/vagas-filtros";
import { VagasTable } from "@/components/vagas/vagas-table";
import { VagasKanban } from "@/components/vagas/vagas-kanban";
import { VagasRealtimeRefresh } from "@/components/vagas/vagas-realtime-refresh";
import { ExportarVagas } from "@/components/vagas/exportar-vagas";
import { VagaSheet } from "@/components/vagas/vaga-sheet";
import { SolicitarVagaSheet } from "@/components/vagas/solicitar-vaga-sheet";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Upload } from "lucide-react";
import Link from "next/link";
import type { MotivoVaga, SituacaoVaga } from "@/types/database";
import { cn } from "@/lib/utils";

// Server Actions desta página disparam push para vários destinatários de
// uma vez (ex.: aprovarVagaGerente notifica gestor + coordenador_rh); o
// default da Vercel (10s no plano Hobby) pode cortar o envio no meio.
export const maxDuration = 30;

const POR_PAGINA = 20;

export default async function VagasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  const isGestor = profile.papel === "gestor";
  const isDiretoria = profile.papel === "diretoria";
  const isAdmin = profile.papel === "admin" || isDiretoria;
  const isGerente = profile.papel === "gerente";
  const isCoordenadorRH = profile.papel === "coordenador_rh";
  const isRecrutador = !isGestor && !isAdmin && !isGerente && !isCoordenadorRH;
  // Diretoria, gerente e RH só visualizam e aprovam/rejeitam as vagas
  // pendentes que lhes cabem — não editam dados da vaga.
  const somenteLeitura = isGestor || isDiretoria || isGerente || isCoordenadorRH;
  const ehKanban = params.view !== "tabela";

  const paginaParam = Number.parseInt(params.pagina ?? "1", 10);
  const pagina = Number.isFinite(paginaParam) && paginaParam > 0 ? paginaParam : 1;

  const vagaFocoId = params.vaga;
  const vagaFoco = vagaFocoId ? await getVagaPorId(vagaFocoId) : null;

  const filtro = {
    unidade_id: params.unidade_id,
    situacao: params.situacao as SituacaoVaga | undefined,
    setor_id: params.setor_id,
    cargo_id: params.cargo_id,
    motivo: params.motivo as MotivoVaga | undefined,
    horario_trabalho_id: params.horario_trabalho_id,
    gestor_id: params.gestor_id,
    status_sla: params.status_sla,
    busca: params.busca,
    suspensa: params.suspensa === "sim" ? true : params.suspensa === "nao" ? false : undefined,
    data_abertura_de: params.data_abertura_de,
    data_abertura_ate: params.data_abertura_ate,
    recrutador_id: isRecrutador
      ? (params.minhas === "sim" ? profile.colaborador_id ?? undefined : undefined)
      : (isAdmin ? params.recrutador_id : undefined),
  };

  // Todas estas lookups são cacheadas entre requisições (unstable_cache), então
  // isso não precisa de Suspense/skeleton próprio: o cabeçalho sai pronto
  // junto com o título, sem loading visível.
  const [
    unidades,
    cargos,
    setores,
    horariosTrabalho,
    colaboradores,
    cargoSetorMap,
    recrutadores,
    unidadesGerente,
  ] = await Promise.all([
    getUnidades(),
    getCargos(),
    getSetores(),
    getHorariosTrabalho(),
    getColaboradores(),
    getCargoSetorMap(),
    isAdmin ? getRecrutadores() : Promise.resolve([]),
    isGerente ? getUnidadesDoProfile(profile.id) : Promise.resolve([]),
  ]);
  const gestores = colaboradores.filter((f) => f.eh_gestor);

  let unidadesGestor: typeof unidades = [];
  if (isGestor) {
    const meuColaborador = colaboradores.find((f) => f.id === profile.colaborador_id);
    const idsExtras = await getUnidadesDoProfile(profile.id);
    const idsPermitidos = new Set(
      [meuColaborador?.unidade_id, ...idsExtras].filter((id): id is string => !!id)
    );
    unidadesGestor = unidades.filter((u) => idsPermitidos.has(u.id));
  }

  return (
    <div className={cn("flex flex-col gap-4", ehKanban && "lg:h-full lg:min-h-0")}>
      <VagasRealtimeRefresh />
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-semibold">{isGestor ? "Minhas solicitações" : "Mapa de Vagas"}</h1>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          {isGestor ? (
            <SolicitarVagaSheet
              cargos={cargos}
              setores={setores}
              horariosTrabalho={horariosTrabalho}
              cargoSetorMap={cargoSetorMap}
              unidadesDisponiveis={unidadesGestor}
              trigger={
                <Button className="col-span-2 w-full sm:w-auto">
                  <Plus className="size-4" />
                  Solicitar vaga
                </Button>
              }
            />
          ) : (
            <>
              <ExportarVagas filtro={filtro} />
              {!isDiretoria && !isGerente && !isCoordenadorRH && (
                <Button
                  variant="outline"
                  nativeButton={false}
                  className="w-full sm:w-auto"
                  render={<Link href="/vagas/importar" />}
                >
                  <Upload className="size-4" />
                  Importar planilha
                </Button>
              )}
              {!isDiretoria && !isGerente && (
                <VagaSheet
                  unidades={unidades}
                  cargos={cargos}
                  setores={setores}
                  horariosTrabalho={horariosTrabalho}
                  colaboradores={colaboradores}
                  cargoSetorMap={cargoSetorMap}
                  trigger={
                    <Button className="col-span-2 w-full sm:w-auto">
                      <Plus className="size-4" />
                      Nova vaga
                    </Button>
                  }
                />
              )}
            </>
          )}
        </div>
      </div>

      <div className="shrink-0">
        <VagasFiltros
          unidades={unidades}
          setores={setores}
          cargos={cargos}
          horariosTrabalho={horariosTrabalho}
          gestores={gestores}
          recrutadores={recrutadores}
          somenteLeitura={isGestor}
          isRecrutador={isRecrutador}
          isAdmin={isAdmin}
        />
      </div>

      <Suspense
        key={ehKanban ? "kanban" : "tabela"}
        fallback={<VagasConteudoSkeleton ehKanban={ehKanban} />}
      >
        <VagasConteudo
          filtro={filtro}
          pagina={pagina}
          ehKanban={ehKanban}
          isAdmin={isAdmin}
          isGestor={isGestor}
          isCoordenadorRH={isCoordenadorRH}
          somenteLeitura={somenteLeitura}
          currentUserId={profile.colaborador_id ?? undefined}
          unidades={unidades}
          cargos={cargos}
          setores={setores}
          horariosTrabalho={horariosTrabalho}
          colaboradores={colaboradores}
          cargoSetorMap={cargoSetorMap}
          unidadesGerente={unidadesGerente}
          vagaFocoId={vagaFocoId}
          vagaFoco={vagaFoco}
        />
      </Suspense>
    </div>
  );
}

async function VagasConteudo({
  filtro,
  pagina,
  ehKanban,
  isAdmin,
  isGestor,
  isCoordenadorRH,
  somenteLeitura,
  currentUserId,
  unidades,
  cargos,
  setores,
  horariosTrabalho,
  colaboradores,
  cargoSetorMap,
  unidadesGerente,
  vagaFocoId,
  vagaFoco,
}: {
  filtro: VagasFiltro;
  pagina: number;
  ehKanban: boolean;
  isAdmin: boolean;
  isGestor: boolean;
  isCoordenadorRH: boolean;
  somenteLeitura: boolean;
  currentUserId: string | undefined;
  unidades: Awaited<ReturnType<typeof getUnidades>>;
  cargos: Awaited<ReturnType<typeof getCargos>>;
  setores: Awaited<ReturnType<typeof getSetores>>;
  horariosTrabalho: Awaited<ReturnType<typeof getHorariosTrabalho>>;
  colaboradores: Awaited<ReturnType<typeof getColaboradores>>;
  cargoSetorMap: Awaited<ReturnType<typeof getCargoSetorMap>>;
  unidadesGerente: Awaited<ReturnType<typeof getUnidadesDoProfile>>;
  vagaFocoId?: string;
  vagaFoco: Awaited<ReturnType<typeof getVagaPorId>>;
}) {
  const { vagas, total } = await getVagas(
    filtro,
    // Kanban mostra tudo (quebrar por páginas distorceria as colunas); a
    // tabela usa paginação real no banco (.range()).
    ehKanban ? undefined : { pagina, porPagina: POR_PAGINA }
  );
  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));

  return (
    <>
      {ehKanban ? (
        <div className="lg:min-h-0 lg:flex-1 lg:overflow-hidden">
          <VagasKanban
            vagas={vagas}
            unidades={unidades}
            cargos={cargos}
            setores={setores}
            horariosTrabalho={horariosTrabalho}
            colaboradores={colaboradores}
            cargoSetorMap={cargoSetorMap}
            isAdmin={isAdmin}
            isGestor={isGestor}
            isCoordenadorRH={isCoordenadorRH}
            somenteLeitura={somenteLeitura}
            currentUserId={currentUserId}
            unidadesGerente={unidadesGerente}
            vagaFocoId={vagaFocoId}
            vagaFoco={vagaFoco}
          />
        </div>
      ) : (
        <>
          <VagasTable
            vagas={vagas}
            unidades={unidades}
            cargos={cargos}
            setores={setores}
            horariosTrabalho={horariosTrabalho}
            colaboradores={colaboradores}
            cargoSetorMap={cargoSetorMap}
            somenteLeitura={somenteLeitura}
            isGestor={isGestor}
            isAdmin={isAdmin}
            isCoordenadorRH={isCoordenadorRH}
            currentUserId={currentUserId}
            unidadesGerente={unidadesGerente}
            vagaFocoId={vagaFocoId}
            vagaFoco={vagaFoco}
          />
          <PaginationControls paginaAtual={pagina} totalPaginas={totalPaginas} />
        </>
      )}
    </>
  );
}

function VagasConteudoSkeleton({ ehKanban }: { ehKanban: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="-mt-2 h-4 w-28" />
      {ehKanban ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-64 w-full" />
          ))}
        </div>
      ) : (
        Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)
      )}
    </div>
  );
}
