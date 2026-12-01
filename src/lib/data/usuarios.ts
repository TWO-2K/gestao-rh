import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function getUsuarios() {
  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: profiles }, { data: profileUnidades }, { data: authList }] =
    await Promise.all([
      supabase.from("profiles").select("id, papel, funcionario_id"),
      supabase.from("profile_unidades").select("profile_id, unidades(id, nome)"),
      admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
    ]);

  const funcionarioIds = (profiles ?? [])
    .filter((p) => p.funcionario_id)
    .map((p) => p.funcionario_id as string);
  const { data: funcionariosComUnidade } = funcionarioIds.length
    ? await supabase
        .from("funcionarios")
        .select("id, nome, unidades(id, nome)")
        .in("id", funcionarioIds)
    : { data: [] };
  const funcionarioPorId = new Map(
    (funcionariosComUnidade ?? []).map((f) => [f.id, f])
  );
  const unidadePorFuncionario = new Map(
    (funcionariosComUnidade ?? []).map((f) => [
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
    const nome = (p.funcionario_id ? funcionarioPorId.get(p.funcionario_id)?.nome : null) ?? "—";
    if (p.papel === "gestor") {
      const unidadeFuncionario =
        p.funcionario_id ? unidadePorFuncionario.get(p.funcionario_id) : null;
      const unidadesExtras = unidadesPorProfile.get(p.id) ?? [];
      const todas = new Map(
        [unidadeFuncionario, ...unidadesExtras]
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
