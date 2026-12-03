import type { MetadataRoute } from "next";
import { getAppConfig } from "@/lib/data/config";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { logoIconUrl, logoMaskableUrl } = await getAppConfig();

  // logoIconUrl/logoMaskableUrl são sempre PNGs 512x512 raster gerados no
  // servidor (ver gerarIcone/gerarMaskable em lib/actions/config.ts) — nunca
  // o arquivo cru enviado pelo admin, que pode não ser quadrado nem PNG e
  // faria o Android descartar o ícone na instalação por não bater com o
  // tamanho declarado. Por isso, quando há logo customizada, só declaramos
  // 512x512 (tamanho real do arquivo gerado) em vez de fingir um 192x192.
  const icons: MetadataRoute.Manifest["icons"] = logoIconUrl
    ? [
        { src: logoIconUrl, sizes: "512x512", type: "image/png", purpose: "any" },
        { src: logoMaskableUrl ?? "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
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
