import type { MetadataRoute } from "next";
import { getAppConfig } from "@/lib/data/config";

function tipoPorUrl(url: string): string {
  const ext = url.split(".").pop()?.toLowerCase().split("?")[0];
  if (ext === "svg") return "image/svg+xml";
  if (ext === "webp") return "image/webp";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  return "image/png";
}

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { logoUrl, logoMaskableUrl } = await getAppConfig();

  const icons: MetadataRoute.Manifest["icons"] = logoUrl
    ? [
        { src: logoUrl, sizes: "192x192", type: tipoPorUrl(logoUrl), purpose: "any" },
        { src: logoUrl, sizes: "512x512", type: tipoPorUrl(logoUrl), purpose: "any" },
        logoMaskableUrl
          ? { src: logoMaskableUrl, sizes: "512x512", type: "image/png", purpose: "maskable" }
          : { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ]
    : [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ];

  return {
    name: "RH +B | Mapa de Vagas",
    short_name: "RH +B",
    description: "Sistema unificado de recrutamento e seleção do Grupo +B",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#ffffff",
    theme_color: "#E2131A",
    icons,
  };
}
