import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/data/profile";
import {
  getAllUnidades,
  getCargoSetorMap,
  getCargosComSetores,
  getCargosPaginado,
  getFuncionariosPaginado,
  getHorariosTrabalho,
  getSetores,
  getUsoCadastros,
  getVagasAbertasPorSetor,
} from "@/lib/data/lookups";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Building2 } from "lucide-react";
import { CadastrosTabs } from "@/components/cadastros/cadastros-tabs";
import { NovaUnidadeForm } from "@/components/cadastros/nova-unidade-form";
import { UnidadeAtivoToggle } from "@/components/cadastros/unidade-ativo-switch";
import { EditarUnidadeDialog } from "@/components/cadastros/editar-unidade-dialog";
import { NovoFuncionarioForm } from "@/components/cadastros/novo-funcionario-form";
import { FuncionarioAtivoToggle } from "@/components/cadastros/funcionario-ativo-switch";
import { EditarFuncionarioDialog } from "@/components/cadastros/editar-funcionario-dialog";
import { NovoCargoForm } from "@/components/cadastros/novo-cargo-form";
import { EditarCargoDialog } from "@/components/cadastros/editar-cargo-dialog";
import { NovoSetorForm } from "@/components/cadastros/novo-setor-form";
import { SetorCard } from "@/components/cadastros/setor-card";
import { NovoHorarioTrabalhoForm } from "@/components/cadastros/novo-horario-trabalho-form";
import { EditarHorarioTrabalhoDialog } from "@/components/cadastros/editar-horario-trabalho-dialog";
import { PaginationControls } from "@/components/shared/pagination-controls";

const POR_PAGINA = 20;

function paginaDaUrl(valor: string | undefined) {
  const n = Number.parseInt(valor ?? "1", 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export default async function CadastrosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const profile = await getCurrentProfile();
  if (!profile || profile.papel === "gestor" || profile.papel === "diretoria") {
    redirect("/vagas");
  }
  const podeEditar = profile.papel === "admin" || profile.papel === "recrutador";

  const paginaCargos = paginaDaUrl(params.pagina_cargos);
  const paginaFuncionarios = paginaDaUrl(params.pagina_funcionarios);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Cadastros</h1>
        <p className="text-sm text-muted-foreground">
          Unidades e catálogo de cargos/setores usados no Mapa de Vagas.
        </p>
      </div>

      <Suspense
        key={`${paginaCargos}-${paginaFuncionarios}`}
        fallback={<CadastrosConteudoSkeleton />}
      >
        <CadastrosConteudo
          podeEditar={podeEditar}
          paginaCargos={paginaCargos}
          paginaFuncionarios={paginaFuncionarios}
        />
      </Suspense>
    </div>
  );
}

async function CadastrosConteudo({
  podeEditar,
  paginaCargos,
  paginaFuncionarios,
}: {
  podeEditar: boolean;
  paginaCargos: number;
  paginaFuncionarios: number;
}) {
  const [
    unidades,
    cargosComSetores,
    { data: cargosOrdenados, total: totalCargos },
    cargoSetorMap,
    { data: funcionarios, total: totalFuncionarios },
    setores,
    horariosTrabalho,
    vagasAbertasPorSetor,
    uso,
  ] = await Promise.all([
    getAllUnidades(),
    getCargosComSetores(),
    getCargosPaginado(paginaCargos, POR_PAGINA),
    getCargoSetorMap(),
    getFuncionariosPaginado(paginaFuncionarios, POR_PAGINA),
    getSetores(),
    getHorariosTrabalho(),
    getVagasAbertasPorSetor(),
    getUsoCadastros(),
  ]);

  const unidadeNomePorId = new Map(unidades.map((u) => [u.id, u.nome]));
  const setorNomePorId = new Map(setores.map((s) => [s.id, s.nome]));

  const cargosCountPorSetorId = new Map<string, number>();
  for (const row of cargosComSetores) {
    cargosCountPorSetorId.set(row.setor_id, (cargosCountPorSetorId.get(row.setor_id) ?? 0) + 1);
  }

  const totalPaginasCargos = Math.max(1, Math.ceil(totalCargos / POR_PAGINA));
  const totalPaginasFuncionarios = Math.max(1, Math.ceil(totalFuncionarios / POR_PAGINA));

  return (
      <CadastrosTabs
        unidadesAction={podeEditar ? <NovaUnidadeForm /> : undefined}
        setoresAction={podeEditar ? <NovoSetorForm /> : undefined}
        cargosAction={podeEditar ? <NovoCargoForm setores={setores} /> : undefined}
        horariosTrabalhoAction={podeEditar ? <NovoHorarioTrabalhoForm /> : undefined}
        funcionariosAction={podeEditar ? <NovoFuncionarioForm unidades={unidades} /> : undefined}
        unidadesContent={
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {unidades.map((u) => (
              <Card key={u.id} className="border-t-4 border-t-primary">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Building2 className="size-5" />
                      </div>
                      <div>
                        <p className="font-heading text-base font-medium">{u.nome}</p>
                        <p className="text-xs text-muted-foreground">{u.codigo ?? "—"}</p>
                      </div>
                    </div>
                    <Badge variant={u.ativo ? "default" : "secondary"}>
                      {u.ativo ? "Ativa" : "Inativa"}
                    </Badge>
                  </div>
                </CardHeader>
                {podeEditar && (
                  <CardContent className="flex items-center gap-2">
                    <EditarUnidadeDialog
                      id={u.id}
                      nome={u.nome}
                      codigo={u.codigo}
                      podeExcluir={!uso.unidadesEmUso.has(u.id)}
                    />
                    <UnidadeAtivoToggle id={u.id} ativo={u.ativo} />
                  </CardContent>
                )}
              </Card>
            ))}
          </div>
        }
        setoresContent={
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {setores.map((s) => (
              <SetorCard
                key={s.id}
                id={s.id}
                nome={s.nome}
                cargosCount={cargosCountPorSetorId.get(s.id) ?? 0}
                vagasAbertasCount={vagasAbertasPorSetor[s.id] ?? 0}
                somenteLeitura={!podeEditar}
                podeExcluir={!uso.setoresEmUso.has(s.id)}
              />
            ))}
          </div>
        }
        cargosContent={
          <div className="flex flex-col gap-4">
            <div className="hidden overflow-x-auto rounded-md border bg-card sm:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cargo</TableHead>
                    <TableHead>Setores onde é usado</TableHead>
                    {podeEditar && <TableHead className="w-28" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cargosOrdenados.map((cargo) => {
                    const setorIdsDoCargo = cargoSetorMap[cargo.id] ?? [];
                    return (
                      <TableRow key={cargo.id}>
                        <TableCell className="font-medium">{cargo.nome}</TableCell>
                        <TableCell className="flex flex-wrap gap-1">
                          {setorIdsDoCargo.map((setorId) => (
                            <Badge key={setorId} variant="outline">
                              {setorNomePorId.get(setorId) ?? "—"}
                            </Badge>
                          ))}
                        </TableCell>
                        {podeEditar && (
                          <TableCell>
                            <EditarCargoDialog
                              id={cargo.id}
                              nome={cargo.nome}
                              setorIds={setorIdsDoCargo}
                              setores={setores}
                              podeExcluir={!uso.cargosEmUso.has(cargo.id)}
                            />
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-col gap-3 sm:hidden">
              {cargosOrdenados.map((cargo) => {
                const setorIdsDoCargo = cargoSetorMap[cargo.id] ?? [];
                return (
                  <Card key={cargo.id}>
                    <CardContent className="flex flex-col gap-3 py-4">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium">{cargo.nome}</p>
                        {podeEditar && (
                          <EditarCargoDialog
                            id={cargo.id}
                            nome={cargo.nome}
                            setorIds={setorIdsDoCargo}
                            setores={setores}
                            podeExcluir={!uso.cargosEmUso.has(cargo.id)}
                          />
                        )}
                      </div>
                      {setorIdsDoCargo.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {setorIdsDoCargo.map((setorId) => (
                            <Badge key={setorId} variant="outline">
                              {setorNomePorId.get(setorId) ?? "—"}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            <div className="px-4">
              <PaginationControls
                paginaAtual={paginaCargos}
                totalPaginas={totalPaginasCargos}
                paramName="pagina_cargos"
              />
            </div>
          </div>
        }
        horariosTrabalhoContent={
          <div className="overflow-x-auto rounded-md border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Horário de trabalho</TableHead>
                  {podeEditar && <TableHead className="w-36" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {horariosTrabalho.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell className="font-medium">{h.nome}</TableCell>
                    {podeEditar && (
                      <TableCell>
                        <EditarHorarioTrabalhoDialog
                          id={h.id}
                          nome={h.nome}
                          podeExcluir={!uso.horariosEmUso.has(h.id)}
                        />
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        }
        funcionariosContent={
          <div className="flex flex-col gap-4">
            <div className="hidden overflow-x-auto rounded-md border bg-card sm:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead>Unidade</TableHead>
                    <TableHead>Gestor</TableHead>
                    <TableHead>Status</TableHead>
                    {podeEditar && <TableHead className="w-56" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {funcionarios.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-medium">{f.nome}</TableCell>
                      <TableCell>{f.email ?? "—"}</TableCell>
                      <TableCell>
                        {f.unidade_id ? unidadeNomePorId.get(f.unidade_id) ?? "—" : "—"}
                      </TableCell>
                      <TableCell>
                        {f.eh_gestor ? <Badge variant="outline">Gestor</Badge> : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={f.ativo ? "default" : "secondary"}>
                          {f.ativo ? "Ativo" : "Inativo"}
                        </Badge>
                      </TableCell>
                      {podeEditar && (
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <EditarFuncionarioDialog
                              id={f.id}
                              nome={f.nome}
                              email={f.email}
                              unidadeId={f.unidade_id}
                              ehGestor={f.eh_gestor}
                              unidades={unidades}
                            />
                            <FuncionarioAtivoToggle id={f.id} ativo={f.ativo} />
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-col gap-3 sm:hidden">
              {funcionarios.map((f) => (
                <Card key={f.id}>
                  <CardContent className="flex flex-col gap-3 py-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <p className="font-medium">{f.nome}</p>
                        <p className="text-xs text-muted-foreground">{f.email ?? "—"}</p>
                      </div>
                      <Badge variant={f.ativo ? "default" : "secondary"}>
                        {f.ativo ? "Ativo" : "Inativo"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      <span>
                        {f.unidade_id ? unidadeNomePorId.get(f.unidade_id) ?? "—" : "—"}
                      </span>
                      {f.eh_gestor && <Badge variant="outline">Gestor</Badge>}
                    </div>
                    {podeEditar && (
                      <div className="flex items-center gap-2">
                        <EditarFuncionarioDialog
                          id={f.id}
                          nome={f.nome}
                          email={f.email}
                          unidadeId={f.unidade_id}
                          ehGestor={f.eh_gestor}
                          unidades={unidades}
                        />
                        <FuncionarioAtivoToggle id={f.id} ativo={f.ativo} />
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="px-4">
              <PaginationControls
                paginaAtual={paginaFuncionarios}
                totalPaginas={totalPaginasFuncionarios}
                paramName="pagina_funcionarios"
              />
            </div>
          </div>
        }
      />
  );
}

function CadastrosConteudoSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-9 w-full sm:w-96" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    </div>
  );
}
