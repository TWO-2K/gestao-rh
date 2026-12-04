"use server";

import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const LOGO_BUCKET = "branding";
const MAX_LOGO_BYTES = 1024 * 1024;
const TIPOS_PERMITIDOS = ["image/png", "image/jpeg", "image/svg+xml", "image/webp"];
const MASKABLE_SIZE = 512;
const MASKABLE_LOGO_SCALE = 0.6;
const ICONE_SIZE = 512;
const ICONE_LOGO_SCALE = 0.8;

async function gerarMaskable(buffer: Buffer): Promise<Buffer> {
  const logoSize = Math.round(MASKABLE_SIZE * MASKABLE_LOGO_SCALE);
  const logo = await sharp(buffer)
    .resize(logoSize, logoSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();

  return sharp({
    create: {
      width: MASKABLE_SIZE,
      height: MASKABLE_SIZE,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 255 },
    },
  })
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toBuffer();
}

// Versão raster quadrada e sem padding extra, pra uso em lugares que
// precisam de um ícone confiável pro SO (manifest "any", apple-touch-icon,
// notificação push) — o arquivo enviado pelo admin pode não ser quadrado nem
// PNG, o que quebra a validação de ícone de instalação do Android.
async function gerarIcone(buffer: Buffer): Promise<Buffer> {
  const logoSize = Math.round(ICONE_SIZE * ICONE_LOGO_SCALE);
  const logo = await sharp(buffer)
    .resize(logoSize, logoSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();

  return sharp({
    create: {
      width: ICONE_SIZE,
      height: ICONE_SIZE,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toBuffer();
}

export async function definirLogo(formData: FormData) {
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Nenhuma imagem foi selecionada." };
  }
  if (!TIPOS_PERMITIDOS.includes(file.type)) {
    return { error: "Formato inválido. Envie PNG, JPG, SVG ou WEBP." };
  }
  if (file.size > MAX_LOGO_BYTES) {
    return { error: "A imagem deve ter no máximo 1 MB." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("papel, colaborador_id")
    .eq("id", user.id)
    .single();
  if (profile?.papel !== "admin") {
    return { error: "Apenas administradores podem alterar o logo." };
  }

  const { data: atual } = await supabase
    .from("app_config")
    .select("logo_path, logo_maskable_path, logo_icon_path")
    .eq("id", true)
    .single();
  const caminhoAnterior = atual?.logo_path ?? null;
  const caminhoMaskableAnterior = atual?.logo_maskable_path ?? null;
  const caminhoIconeAnterior = atual?.logo_icon_path ?? null;

  const buffer = Buffer.from(await file.arrayBuffer());

  let maskableBuffer: Buffer | null = null;
  try {
    maskableBuffer = await gerarMaskable(buffer);
  } catch (err) {
    console.error("definirLogo: falha ao gerar versão maskable", err);
  }

  let iconeBuffer: Buffer | null = null;
  try {
    iconeBuffer = await gerarIcone(buffer);
  } catch (err) {
    console.error("definirLogo: falha ao gerar versão ícone", err);
  }

  const extensao = file.name.split(".").pop() || "png";
  const caminho = `logo-${Date.now()}.${extensao}`;
  const { error: uploadError } = await supabase.storage
    .from(LOGO_BUCKET)
    .upload(caminho, buffer, { contentType: file.type, upsert: false });
  if (uploadError) {
    console.error("definirLogo: falha ao enviar imagem", uploadError);
    return { error: uploadError.message };
  }

  let caminhoMaskable: string | null = null;
  if (maskableBuffer) {
    caminhoMaskable = `logo-maskable-${Date.now()}.png`;
    const { error: uploadMaskableError } = await supabase.storage
      .from(LOGO_BUCKET)
      .upload(caminhoMaskable, maskableBuffer, { contentType: "image/png", upsert: false });
    if (uploadMaskableError) {
      console.error("definirLogo: falha ao enviar versão maskable", uploadMaskableError);
      caminhoMaskable = null;
    }
  }

  let caminhoIcone: string | null = null;
  if (iconeBuffer) {
    caminhoIcone = `logo-icone-${Date.now()}.png`;
    const { error: uploadIconeError } = await supabase.storage
      .from(LOGO_BUCKET)
      .upload(caminhoIcone, iconeBuffer, { contentType: "image/png", upsert: false });
    if (uploadIconeError) {
      console.error("definirLogo: falha ao enviar versão ícone", uploadIconeError);
      caminhoIcone = null;
    }
  }

  const { error: updateError } = await supabase
    .from("app_config")
    .update({
      logo_path: caminho,
      logo_maskable_path: caminhoMaskable,
      logo_icon_path: caminhoIcone,
      logo_atualizado_por: profile.colaborador_id,
      logo_atualizado_em: new Date().toISOString(),
    })
    .eq("id", true);
  if (updateError) {
    console.error("definirLogo: falha ao atualizar configuração", updateError);
    const caminhosParaRemover = [
      caminho,
      ...(caminhoMaskable ? [caminhoMaskable] : []),
      ...(caminhoIcone ? [caminhoIcone] : []),
    ];
    await supabase.storage.from(LOGO_BUCKET).remove(caminhosParaRemover);
    return { error: updateError.message };
  }

  const caminhosAntigos = [
    ...(caminhoAnterior && caminhoAnterior !== caminho ? [caminhoAnterior] : []),
    ...(caminhoMaskableAnterior && caminhoMaskableAnterior !== caminhoMaskable ? [caminhoMaskableAnterior] : []),
    ...(caminhoIconeAnterior && caminhoIconeAnterior !== caminhoIcone ? [caminhoIconeAnterior] : []),
  ];
  if (caminhosAntigos.length > 0) {
    await supabase.storage.from(LOGO_BUCKET).remove(caminhosAntigos);
  }

  revalidatePath("/", "layout");
  return { error: null };
}

export async function removerLogo() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("papel, colaborador_id")
    .eq("id", user.id)
    .single();
  if (profile?.papel !== "admin") {
    return { error: "Apenas administradores podem alterar o logo." };
  }

  const { data: atual } = await supabase
    .from("app_config")
    .select("logo_path, logo_maskable_path, logo_icon_path")
    .eq("id", true)
    .single();
  const caminhoAnterior = atual?.logo_path ?? null;
  const caminhoMaskableAnterior = atual?.logo_maskable_path ?? null;
  const caminhoIconeAnterior = atual?.logo_icon_path ?? null;
  if (!caminhoAnterior) {
    return { error: null };
  }

  const { error: updateError } = await supabase
    .from("app_config")
    .update({
      logo_path: null,
      logo_maskable_path: null,
      logo_icon_path: null,
      logo_atualizado_por: profile.colaborador_id,
      logo_atualizado_em: new Date().toISOString(),
    })
    .eq("id", true);
  if (updateError) {
    console.error("removerLogo: falha ao atualizar configuração", updateError);
    return { error: updateError.message };
  }

  const caminhosParaRemover = [
    caminhoAnterior,
    ...(caminhoMaskableAnterior ? [caminhoMaskableAnterior] : []),
    ...(caminhoIconeAnterior ? [caminhoIconeAnterior] : []),
  ];
  await supabase.storage.from(LOGO_BUCKET).remove(caminhosParaRemover);

  revalidatePath("/", "layout");
  return { error: null };
}
