import { z } from "zod";

/**
 * Briques communes des contrats d'API. Chaque réponse du serveur est
 * validée par ces schémas avant d'atteindre les écrans ; chaque requête
 * l'est aussi côté serveur (microservices et serveur simulé).
 */

/** Identifiant interne : minuscules, chiffres, tirets (sûr dans une URL). */
export const IdSchema = z.string().regex(/^[a-z0-9-]{1,60}$/, "Identifiant invalide");
export const StudentCodeSchema = z.string().regex(/^[A-Z]{3}-\d{4}$/, "Code élève invalide");

/** Texte libre saisi par un adulte : borné, sans caractères de contrôle. */
export function text(max: number, min = 0) {
  return z
    .string()
    .trim()
    .min(min)
    .max(max)
    // Tout caractère de contrôle Unicode (Cc), sauf tabulation et retours à la ligne.
    .refine((v) => !/[^\P{Cc}\t\n\r]/u.test(v), "Caractères non autorisés");
}

export const ToneSchema = z.enum(["mint", "peach", "pink", "sand", "lilac", "grey"]);
export type Tone = z.infer<typeof ToneSchema>;

export const ClassColorSchema = z.enum(["teal", "peach", "lilac", "sand", "pink"]);
export type ClassColor = z.infer<typeof ClassColorSchema>;

export const IllustrationSchema = z.enum(["piano", "recorder", "violin", "conga", "guitar", "clarinet"]);
export type IllustrationKey = z.infer<typeof IllustrationSchema>;

export const LevelSchema = z.enum(["eveil", "initiation", "cycle1", "cycle2"]);
export type Level = z.infer<typeof LevelSchema>;

export const InstrumentSchema = z.enum(["none", "piano", "violin", "guitar", "clarinet", "recorder", "percussion", "voice"]);
export type Instrument = z.infer<typeof InstrumentSchema>;

export const SeveritySchema = z.enum(["ok", "warn", "err"]);
export type Severity = z.infer<typeof SeveritySchema>;

/** Horodatage en millisecondes (heure du serveur). */
export const TimestampSchema = z.number().int().nonnegative();

export const EmptySchema = z.object({}).strict();
export const OkSchema = z.object({ ok: z.literal(true) });
