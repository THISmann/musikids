import { z } from "./zod";

/**
 * Variables d'environnement publiques (préfixe VITE_), validées au
 * démarrage. Elles finissent dans le bundle : n'y mettre aucun secret.
 */
const EnvSchema = z
  .object({
    VITE_API_MODE: z.enum(["mock", "http"]).default("mock"),
    VITE_API_URL: z.url({ protocol: /^https?$/ }).optional(),
    VITE_LIVE_URL: z.url({ protocol: /^wss?$/ }).optional(),
    /** Adresse de l'application élève, imprimée sur les cartes et la fiche d'installation. */
    VITE_STUDENT_APP_URL: z.url({ protocol: /^https?$/ }).optional(),
  })
  .refine((env) => env.VITE_API_MODE === "mock" || env.VITE_API_URL, {
    error: "VITE_API_URL est obligatoire quand VITE_API_MODE=http",
  });

const parsed = EnvSchema.safeParse(import.meta.env);
if (!parsed.success) {
  throw new Error(`Configuration invalide : ${z.prettifyError(parsed.error)}`);
}

export const env = {
  apiMode: parsed.data.VITE_API_MODE,
  apiUrl: parsed.data.VITE_API_URL?.replace(/\/$/, "") ?? "",
  liveUrl: parsed.data.VITE_LIVE_URL ?? "",
  studentAppUrl: (parsed.data.VITE_STUDENT_APP_URL ?? (import.meta.env.DEV ? "http://localhost:5174" : "https://app.musikids.fr")).replace(/\/$/, ""),
  isMock: parsed.data.VITE_API_MODE === "mock",
  isProduction: import.meta.env.PROD,
} as const;
