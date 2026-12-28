import type { NextConfig } from "next";
// Aucune ressource externe : tout est servi depuis l'origine. Politique
// bloquante sans nonce (pages statiques conservées) ; les violations sont
// journalisées par /api/csp-report.
const isDev = process.env.NODE_ENV === "development";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "report-uri /api/csp-report",
  "report-to csp",
].join("; ");
const config: NextConfig = {
  poweredByHeader: false,
  distDir: process.env.PLAYWRIGHT_ISOLATED === "1" ? ".next-e2e" : ".next",
  // Ancien second comparateur : le parcours unique est /comparaison.
  async redirects() {
    return [
      { source: "/demo/instat", destination: "/comparaison", permanent: true },
    ];
  },
  // Logo lu à l'exécution par les images de partage des produits.
  outputFileTracingIncludes: {
    "/catalogue/*/opengraph-image": ["./public/brand/atoutprix-original.png"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "Reporting-Endpoints", value: 'csp="/api/csp-report"' },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};
export default config;
