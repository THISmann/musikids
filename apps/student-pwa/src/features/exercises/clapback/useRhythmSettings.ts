import type { Level } from "@musikids/music-core/exercises/clapback";
import { useSession } from "../../../services/session/sessionStore";

/**
 * Réglages communs aux exercices de rythme : latence mesurée pour la
 * sortie audio choisie (calibration 2.9) et tolérance selon le niveau.
 */
export function useRhythmSettings() {
  const preferences = useSession((s) => s.preferences);
  const level = useSession((s) => s.profile?.level);
  const measured = preferences.latencyMs[preferences.audioOutput];
  const tolerance: Level = level === "cycle1" ? "intermediate" : "beginner";
  return { latencyMs: measured ?? 0, calibrated: measured !== null, tolerance };
}
