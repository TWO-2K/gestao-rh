import { createClient } from "@/lib/supabase/server";

export type ProfilePermissoes = {
  is_superadmin: boolean;
  profile_permissoes: { permissao_id: string }[];
};

export function temPermissao(profile: ProfilePermissoes, permissao: string): boolean {
  if (profile.is_superadmin) return true;
  return profile.profile_permissoes.some((p) => p.permissao_id === permissao);
}

export async function exigirPermissao(permissao: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" } as const;

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_superadmin, profile_permissoes(permissao_id)")
    .eq("id", user.id)
    .single();

  if (!profile || !temPermissao(profile, permissao)) {
    return { error: "Sem permissão" } as const;
  }
  return { error: null, profile } as const;
}
