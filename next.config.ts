import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  images: {
    // Toda logo customizada usada com <Image unoptimized> hoje — isto é só
    // uma rede de segurança caso algum <Image> dela seja adicionado sem
    // unoptimized no futuro (sem isto, o otimizador rejeitaria o domínio
    // externo e a imagem renderizaria em branco).
    remotePatterns: [
      {
        protocol: "https",
        hostname: "atnburclxouoecakvrfg.supabase.co",
        pathname: "/storage/v1/object/public/branding/**",
      },
    ],
  },
  onDemandEntries: {
    maxInactiveAge: 60 * 60 * 1000,
    pagesBufferLength: 10,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
    staleTimes: {
      dynamic: 30,
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
