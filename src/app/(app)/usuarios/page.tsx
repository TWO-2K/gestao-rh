import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/data/profile";
import { getUsuarios } from "@/lib/data/usuarios";
import { getAllUnidades, getColaboradores } from "@/lib/data/lookups";
import { Skeleton } from "@/components/ui/skeleton";
import type { PapelUsuario } from "@/types/database";
import { UsuariosLista } from "@/components/usuarios/usuarios-lista";

export default async function UsuariosPage() {
  const profile = await getCurrentProfile();
  if (!profile || profile.papel !== "admin") {
    redirect("/vagas");
  }
  const isAdmin = profile.papel === "admin";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Usuários</h1>
          <p className="text-sm text-muted-foreground">
            Contas de acesso ao sistema, papel e unidades que cada recrutador(a) pode ver.
          </p>
        </div>
      </div>

      <Suspense fallback={<UsuariosConteudoSkeleton />}>
        <UsuariosConteudo isAdmin={isAdmin} papelAtor={profile.papel} />
      </Suspense>
    </div>
  );
}

async function UsuariosConteudo({
  isAdmin,
  papelAtor,
}: {
  isAdmin: boolean;
  papelAtor: PapelUsuario;
}) {
  const [usuarios, unidades, colaboradores] = await Promise.all([
    getUsuarios(),
    getAllUnidades(),
    getColaboradores(),
  ]);

  return (
    <UsuariosLista
      usuariosIniciais={usuarios}
      unidades={unidades}
      colaboradores={colaboradores}
      papelAtor={papelAtor}
      isAdmin={isAdmin}
    />
  );
}

function UsuariosConteudoSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}
