import { boolEnv, commonEnv, dbEnv, listEnv, loadEnv } from "@musikids/service-kit/config";
import { z } from "zod";

export const identityEnv = {
  ...commonEnv,
  ...dbEnv,
  /** Clé privée Ed25519 qui signe les jetons d'accès (détenue par ce seul service). */
  JWT_PRIVATE_KEY: z.string().min(40),
  /** Clé AES-256 (32 octets en base64) qui chiffre les secrets TOTP en base. */
  TOTP_ENCRYPTION_KEY: z.string().refine((v) => Buffer.from(v, "base64").length === 32, "32 octets en base64"),
  /** Origines des applications : elles choisissent le cookie de session (adulte ou élève). */
  STAFF_ORIGINS: listEnv,
  STUDENT_ORIGINS: listEnv,
  /** `Secure` sur les cookies (désactivable seulement pour un test local en http). */
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  ACCESS_TTL_S: z.coerce.number().int().min(60).max(3600).default(600),
  CLASSROOM_URL: z.url(),
  AUDIT_URL: z.url(),
  /** Démo : secrets TOTP connus des administrateurs (`email:SECRET,…`), pour les tests de bout en bout. */
  DEMO_TOTP_SECRETS: z.string().default(""),
  /** Démo : validation parentale simulée après ce délai (0 = jamais, en production). */
  PARENT_AUTO_VALIDATE_MS: z.coerce.number().int().min(0).default(0),
  LOG_REQUESTS: boolEnv,
};

export type IdentityConfig = ReturnType<typeof loadIdentityConfig>;

export function loadIdentityConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv(identityEnv, env);
}
