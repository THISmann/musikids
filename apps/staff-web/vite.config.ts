/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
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
    },
    server: { port: 5175, strictPort: true },
    preview: { port: 4174, strictPort: true, headers },
    plugins: [react(), securityHeadersFile(headers)],
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.ts"],
      css: false,
      restoreMocks: true,
    },
  };
});
