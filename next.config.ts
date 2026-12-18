import type { NextConfig } from "next";

// Só no desenvolvimento: deixa o celular (pelo IP do computador, em ORIGENS_EXTRAS) carregar os scripts do servidor de teste.
// Em produção (build/start) esta opção não tem efeito.
const hostsDeTeste = (process.env.ORIGENS_EXTRAS || '').split(',').map(s => s.trim()).filter(Boolean)
  .map(o => { try { return new URL(o).hostname; } catch { return ''; } }).filter(Boolean);

const nextConfig: NextConfig = {
  allowedDevOrigins: hostsDeTeste,
  cacheComponents: true,
  partialPrefetching: true,
  output: "standalone",          // gera a pasta enxuta que o Docker/Coolify usa
  poweredByHeader: false,
  serverExternalPackages: ["mysql2"],
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] }, {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};

export default nextConfig;
