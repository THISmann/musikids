import { z } from "../../config/zod";

/**
 * Préférences d'interface, non sensibles, dans le localStorage. Elles sont
 * relues avec un schéma : une valeur modifiée à la main ou corrompue est
 * ignorée au lieu de casser l'application.
 */
const PreferencesSchema = z.object({
  /** L'enfant a choisi « Essayer sans compte ». */
  guest: z.boolean().default(false),
  naming: z.enum(["latin", "letters"]).default("latin"),
  audioOutput: z.enum(["speaker", "headphones"]).default("speaker"),
  /** Latence mesurée par sortie audio, en millisecondes. */
  latencyMs: z.object({ speaker: z.number().min(0).max(600).nullable(), headphones: z.number().min(0).max(600).nullable() })
    .default({ speaker: null, headphones: null }),
  installDismissed: z.boolean().default(false),
});
export type Preferences = z.infer<typeof PreferencesSchema>;

const KEY = "musikids.preferences.v1";

export function loadPreferences(): Preferences {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = PreferencesSchema.safeParse(raw ? JSON.parse(raw) : {});
    if (parsed.success) return parsed.data;
  } catch {
    // Stockage indisponible (navigation privée) ou JSON invalide.
  }
  return PreferencesSchema.parse({});
}

export function savePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    // Sans stockage, les préférences restent valables pour la session.
  }
}
