/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { buildSecurityHeaders } from "./security-headers.ts";

/** Écrit `dist/_headers` à partir des en-têtes de sécurité. */
function securityHeadersFile(headers: Record<string, string>): Plugin {
  return {
    name: "musikids:security-headers-file",
    apply: "build",
    generateBundle() {
      const body = Object.entries(headers)
        .map(([name, value]) => `  ${name}: ${value}`)
        .join("\n");
      this.emitFile({ type: "asset", fileName: "_headers", source: `/*\n${body}\n` });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const origins = [env.VITE_API_URL, env.VITE_LIVE_URL].filter((u): u is string => Boolean(u));
  const headers = buildSecurityHeaders(origins.map((u) => new URL(u).origin));

  return {
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    build: {
      target: "es2022",
      sourcemap: false,
      rolldownOptions: {
        output: {
          // zod et sa configuration (`jitless`) dans le même morceau, évalué avant
          // tout schéma : sinon un schéma créé plus tôt teste `new Function` (CSP).
          codeSplitting: { groups: [{ name: "zod", test: /node_modules[\\/]zod[\\/]|src[\\/]config[\\/]zod\.ts/ }] },
        },
      },
    },
    preview: { headers },
    plugins: [
      react(),
      securityHeadersFile(headers),
      VitePWA({
        // Pas de script d'enregistrement en ligne (CSP) : l'enregistrement
        // se fait depuis le code applicatif (src/app/pwa/registerSW.ts).
        injectRegister: false,
        // La nouvelle version attend la fermeture de l'app : elle n'est
        // jamais appliquée au milieu d'un exercice ou d'un quiz.
        registerType: "prompt",
        // Les icônes du manifeste sont déjà précachées par les globPatterns.
        includeManifestIcons: false,
        manifest: {
          id: "/",
          name: "MusiKids",
          short_name: "MusiKids",
          description: "Solfège, instruments et jeux d'écoute pour apprendre la musique en t'amusant.",
          lang: "fr",
          dir: "ltr",
          start_url: "/",
          scope: "/",
          display: "standalone",
          orientation: "any",
          background_color: "#FFFFFF",
          theme_color: "#23837D",
          categories: ["education", "music", "kids"],
          icons: [
            { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
            { src: "pwa-512.png", sizes: "512x512", type: "image/png" },
            { src: "pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        },
        workbox: {
          // Un seul fichier sw.js : la CSP (Trusted Types) s'applique aussi au
          // service worker et bloquerait importScripts() vers le runtime Workbox.
          inlineWorkboxRuntime: true,
          globPatterns: ["**/*.{js,css,html,svg,png,woff2,webmanifest}"],
          navigateFallback: "/index.html",
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              // Sons et partitions : chargés à la demande, gardés hors ligne.
              urlPattern: ({ url }) => url.pathname.startsWith("/media/"),
              handler: "CacheFirst",
              options: {
                cacheName: "musikids-media",
                expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 90 },
              },
            },
          ],
        },
      }),
    ],
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.ts"],
      css: false,
      restoreMocks: true,
    },
  };
});
