import { z } from "zod";

/**
 * Lecture de la configuration depuis l'environnement, validée au démarrage :
 * un service mal configuré refuse de démarrer au lieu de tourner à moitié.
 * Les messages ne contiennent que le nom des variables, jamais leur valeur.
 */
export function loadEnv<T extends z.ZodRawShape>(shape: T, env: NodeJS.ProcessEnv = process.env): z.output<z.ZodObject<T>> {
  const parsed = z.object(shape).safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `- ${i.path.join(".")} : ${i.message}`);
    throw new Error(`Configuration invalide :\n${lines.join("\n")}`);
  }
  return parsed.data;
}

const bool = z
  .enum(["true", "false", "1", "0"])
  .default("false")
  .transform((v) => v === "true" || v === "1");

/** Variables communes à tous les services. */
export const commonEnv = {
  PORT: z.coerce.number().int().min(1).max(65535),
  HOST: z.string().default("0.0.0.0"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  /** Secret partagé des appels de service à service (en-tête `x-internal-token`). */
  INTERNAL_TOKEN: z.string().min(32, "32 caractères au moins"),
  /** Clé publique Ed25519 (PEM, ou PEM encodé en base64) qui vérifie les jetons d'accès. */
  JWT_PUBLIC_KEY: z.string().min(40),
};

export const dbEnv = {
  DATABASE_URL: z.string().startsWith("postgres"),
  /** Données de démonstration au premier démarrage (développement uniquement). */
  SEED_DEMO: bool,
};

export const boolEnv = bool;

/** Liste séparée par des virgules (origines autorisées…). */
export const listEnv = z
  .string()
  .default("")
  .transform((v) =>
    v
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );

/** Les clés arrivent en PEM, ou en PEM encodé en base64 (une seule ligne dans un `.env`). */
export function readPem(value: string): string {
  const text = value.trim();
  return text.startsWith("-----BEGIN") ? text.replace(/\\n/g, "\n") : Buffer.from(text, "base64").toString("utf8");
}
