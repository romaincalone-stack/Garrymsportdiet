import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { NextConfig } from "next";

// En-têtes de sécurité : l'espace contient des données personnelles (et, dès l'étape 2, de santé).
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }
];

// Site vitrine : règle CSP (liste de ce que la page a le droit de charger). Les scripts écrits dans la page sont reconnus à leur
// empreinte, calculée à la construction dans public/ : après une modification du site, reconstruire suffit.
// Les pages de l'espace reçoivent la leur de proxy.ts, avec un code à usage unique.
function siteCsp(file: string) {
  const html = readFileSync(`${process.cwd()}/public/${file}`, "utf8");
  const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
  return ["default-src 'self'", `script-src 'self' ${hashes.join(" ")}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
    "connect-src 'self' https://world.openfoodfacts.org", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"].join("; ");
}
const csp = (source: string, file: string) => ({ source, headers: [{ key: "Content-Security-Policy", value: siteCsp(file) }] });
const DAY = "public, max-age=86400, stale-while-revalidate=604800";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Le dépôt contient deux package-lock (racine et espace) : la racine de l'application est ce dossier.
  turbopack: { root: process.cwd() },
  // Fiches conseils en PDF : 5 Mo au plus (vérifié aussi dans uploadDocument).
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // Le site vitrine (copié dans public/ par scripts/sync-site.mjs) s'affiche à l'adresse racine.
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/index.html" }, { source: "/favicon.ico", destination: "/logo.png" }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      csp("/", "index.html"), csp("/index.html", "index.html"), csp("/assiette.html", "assiette.html"),
      // « Mon assiette » lit les codes-barres avec l'appareil photo ; règle placée après la règle générale, qu'elle remplace.
      { source: "/assiette.html", headers: [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" }] },
      // Photos, polices et bibliothèques du site : gardées un jour par le navigateur, puis revérifiées en arrière-plan.
      ...["img", "fonts", "vendor", "data"].map(d => ({ source: `/${d}/:path*`, headers: [{ key: "Cache-Control", value: DAY }] }))
    ];
  }
};

export default nextConfig;
