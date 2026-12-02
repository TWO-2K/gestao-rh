import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function getUsuarios() {
  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: profiles }, { data: profileUnidades }, { data: authList }] =
    await Promise.all([
      supabase.from("profiles").select("id, papel, colaborador_id"),
      supabase.from("profile_unidades").select("profile_id, unidades(id, nome)"),
      admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
    ]);

  const colaboradorIds = (profiles ?? [])
    .filter((p) => p.colaborador_id)
    .map((p) => p.colaborador_id as string);
  const { data: colaboradoresComUnidade } = colaboradorIds.length
    ? await supabase
        .from("colaboradores")
        .select("id, nome, unidades(id, nome)")
        .in("id", colaboradorIds)
    : { data: [] };
  const colaboradorPorId = new Map(
    (colaboradoresComUnidade ?? []).map((f) => [f.id, f])
  );
  const unidadePorColaborador = new Map(
    (colaboradoresComUnidade ?? []).map((f) => [
      f.id,
      f.unidades as unknown as { id: string; nome: string } | null,
    ])
  );

  const emailPorId = new Map(authList?.users.map((u) => [u.id, u.email ?? ""]));
  const bloqueadoPorId = new Map(
    authList?.users.map((u) => [
      u.id,
      !!u.banned_until && new Date(u.banned_until) > new Date(),
    ])
  );

  const unidadesPorProfile = new Map<string, { id: string; nome: string }[]>();
  for (const row of profileUnidades ?? []) {
    const unidade = row.unidades as unknown as { id: string; nome: string } | null;
    if (!unidade) continue;
    if (!unidadesPorProfile.has(row.profile_id)) unidadesPorProfile.set(row.profile_id, []);
    unidadesPorProfile.get(row.profile_id)!.push(unidade);
  }

  const usuarios = (profiles ?? []).map((p) => {
    const nome = (p.colaborador_id ? colaboradorPorId.get(p.colaborador_id)?.nome : null) ?? "—";
    if (p.papel === "gestor") {
      const unidadeColaborador =
        p.colaborador_id ? unidadePorColaborador.get(p.colaborador_id) : null;
      const unidadesExtras = unidadesPorProfile.get(p.id) ?? [];
      const todas = new Map(
        [unidadeColaborador, ...unidadesExtras]
          .filter((u): u is { id: string; nome: string } => !!u)
          .map((u) => [u.id, u])
      );
      return {
        ...p,
        nome,
        email: emailPorId.get(p.id) ?? "",
        bloqueado: bloqueadoPorId.get(p.id) ?? false,
        unidades: [...todas.values()],
      };
    }
    return {
      ...p,
      nome,
      email: emailPorId.get(p.id) ?? "",
      bloqueado: bloqueadoPorId.get(p.id) ?? false,
      unidades: unidadesPorProfile.get(p.id) ?? [],
    };
  });

  return usuarios.sort((a, b) => a.nome.localeCompare(b.nome));
}
