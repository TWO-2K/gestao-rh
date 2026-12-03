import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { MARCA } from "@/lib/constants";

const LOGO_BUCKET = "branding";

const getLogoConfig = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("app_config")
    .select("logo_path, logo_maskable_path, logo_icon_path")
    .eq("id", true)
    .single();
  return {
    logoPath: data?.logo_path ?? null,
    logoMaskablePath: data?.logo_maskable_path ?? null,
    logoIconPath: data?.logo_icon_path ?? null,
  };
});

export async function getLogoUrl() {
  const supabase = await createClient();
  const { logoPath } = await getLogoConfig();

  if (!logoPath) return MARCA.logoPadrao;

  return supabase.storage.from(LOGO_BUCKET).getPublicUrl(logoPath).data.publicUrl;
}

export async function getLogoUrlAdmin(admin: ReturnType<typeof createAdminClient>) {
  const { data } = await admin.from("app_config").select("logo_icon_path").eq("id", true).single();
  const logoIconPath = data?.logo_icon_path ?? null;
  if (!logoIconPath) return null;
  return admin.storage.from(LOGO_BUCKET).getPublicUrl(logoIconPath).data.publicUrl;
}

export async function getAppConfig() {
  const supabase = await createClient();
  const { logoPath, logoMaskablePath, logoIconPath } = await getLogoConfig();

  const logoUrl = logoPath
    ? supabase.storage.from(LOGO_BUCKET).getPublicUrl(logoPath).data.publicUrl
    : null;
  const logoMaskableUrl = logoMaskablePath
    ? supabase.storage.from(LOGO_BUCKET).getPublicUrl(logoMaskablePath).data.publicUrl
    : null;
  const logoIconUrl = logoIconPath
    ? supabase.storage.from(LOGO_BUCKET).getPublicUrl(logoIconPath).data.publicUrl
    : null;

  return { logoUrl, logoMaskableUrl, logoIconUrl };
}

export async function getUsuariosComPushAtivo() {
  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: subs, error }, { data: profiles }, { data: authList }] = await Promise.all([
    supabase
      .from("push_subscriptions")
      .select("profile_id, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, colaboradores(nome)"),
    admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
  ]);

  if (error || !subs) return [];

  const nomePorId = new Map(
    (profiles ?? []).map((p) => [p.id, (p.colaboradores as { nome: string } | null)?.nome ?? "—"])
  );
  const emailPorId = new Map(authList?.users.map((u) => [u.id, u.email ?? ""]));

  const porUsuario = new Map<
    string,
    { nome: string; email: string; dispositivos: number; ultimaAtivacao: string }
  >();

  for (const row of subs) {
    const existente = porUsuario.get(row.profile_id);
    if (existente) {
      existente.dispositivos += 1;
      continue;
    }

    porUsuario.set(row.profile_id, {
      nome: nomePorId.get(row.profile_id) ?? "—",
      email: emailPorId.get(row.profile_id) ?? "",
      dispositivos: 1,
      ultimaAtivacao: row.created_at,
    });
  }

  return Array.from(porUsuario.values());
}
