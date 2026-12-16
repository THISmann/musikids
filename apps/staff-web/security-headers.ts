/**
 * En-têtes de sécurité HTTP de l'espace enseignant / back-office : une
 * seule source de vérité.
 *
 * Ils sont appliqués par `vite preview` et écrits dans `dist/_headers`
 * (format Netlify / Cloudflare Pages) au build. `deploy/nginx.conf` reprend
 * exactement les mêmes valeurs.
 *
 * Ils ne sont pas appliqués au serveur de développement : le rechargement
 * à chaud de React injecte un script en ligne que la CSP bloquerait.
 */
export function buildSecurityHeaders(extraConnectOrigins: readonly string[] = []): Record<string, string> {
  const connect = ["'self'", ...extraConnectOrigins].join(" ");

  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    // Les styles dynamiques passent par le CSSOM (élément.style), que la CSP
    // n'interdit pas : aucun 'unsafe-inline' n'est nécessaire.
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "media-src 'self' blob:",
    `connect-src ${connect}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "require-trusted-types-for 'script'",
  ].join("; ");

  return {
    "Content-Security-Policy": csp,
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    // Micro : commentaire vocal de correction. Plein écran : mode projection.
    "Permissions-Policy":
      "microphone=(self), fullscreen=(self), camera=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    "X-Frame-Options": "DENY",
  };
}
