import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/data/profile";
import { getVagaPorId, getVagas } from "@/lib/data/vagas";
import {
  getCargoSetorMap,
  getCargos,
  getColaboradores,
  getHorariosTrabalho,
  getSetores,
  getUnidades,
  getUnidadesDoProfile,
} from "@/lib/data/lookups";
import { VagasTable } from "@/components/vagas/vagas-table";
import { VagasRealtimeRefresh } from "@/components/vagas/vagas-realtime-refresh";

export default async function AprovacoesPage({
  searchParams,
}: {
  searchParams: Promise<{ vaga?: string }>;
}) {
  const [profile, params] = await Promise.all([getCurrentProfile(), searchParams]);
  if (!profile) redirect("/login");

  const papel = profile.papel;
  if (!["gerente", "diretoria", "coordenador_rh", "admin"].includes(papel)) {
    redirect("/vagas");
  }

  const situacao = papel === "gerente"
    ? "pendente_gerente"
    : papel === "coordenador_rh"
      ? "aguardando_rh"
      : "aguardando_diretoria";
  const [resultado, unidades, cargos, setores, horariosTrabalho, colaboradores, cargoSetorMap, unidadesGerente, vagaFoco] = await Promise.all([
    getVagas({ situacao }),
    getUnidades(),
    getCargos(),
    getSetores(),
    getHorariosTrabalho(),
    getColaboradores(),
    getCargoSetorMap(),
    papel === "gerente" ? getUnidadesDoProfile(profile.id) : Promise.resolve([]),
    params.vaga ? getVagaPorId(params.vaga) : Promise.resolve(null),
  ]);
  const unidadeDoGerente = colaboradores.find((colaborador) => colaborador.id === profile.colaborador_id)?.unidade_id;
  const unidadesGerentePermitidas = papel === "gerente"
    ? [...new Set([...unidadesGerente, ...(unidadeDoGerente ? [unidadeDoGerente] : [])])]
    : [];

  return (
    <div className="flex flex-col gap-4">
      <VagasRealtimeRefresh />
      <header>
        <h1 className="text-xl font-semibold">Aprovações</h1>
        <p className="text-sm text-muted-foreground">
          Solicitações aguardando sua aprovação ({resultado.total}).
        </p>
      </header>
      <VagasTable
        vagas={resultado.vagas}
        unidades={unidades}
        cargos={cargos}
        setores={setores}
        horariosTrabalho={horariosTrabalho}
        colaboradores={colaboradores}
        cargoSetorMap={cargoSetorMap}
        somenteLeitura
        compactMobile
        isAdmin={papel === "admin" || papel === "diretoria"}
        isCoordenadorRH={papel === "coordenador_rh"}
        currentUserId={profile.colaborador_id ?? undefined}
        unidadesGerente={unidadesGerentePermitidas}
        vagaFocoId={params.vaga}
        vagaFoco={vagaFoco}
      />
    </div>
  );
}
