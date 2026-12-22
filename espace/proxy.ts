import { NextResponse, type NextRequest } from "next/server";

/**
 * Règle CSP des pages de l'espace : le navigateur n'exécute que les scripts marqués du code à usage unique de cette réponse.
 * Next lit ce code dans l'en-tête de la requête et le pose sur ses scripts. Aucun contrôle d'accès ici : il se fait dans chaque page et action.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64"), dev = process.env.NODE_ENV === "development";
  const csp = ["default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"].join("; ");
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

// Tout sauf l'accueil du site vitrine (règle dans next.config.ts), les fichiers et les fiches PDF.
export const config = { matcher: ["/((?!_next/|img/|fonts/|vendor/|data/|espace/fiches/|.*\\.[a-z0-9]+$).+)"] };
