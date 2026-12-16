/**
 * Règles de réussite communes.
 *
 * Quiz d'étape (§ feuille de route) : 10 questions, 7/10 minimum, soit
 * 3,5 étoiles sur 5, pour débloquer l'étape suivante.
 */
export const STEP_QUIZ_LENGTH = 10;
export const STEP_QUIZ_PASS = 7;

/** Étoiles sur 5, par demi-étoile : 8/10 → 4. */
export function quizStars(score: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((score / total) * 10) / 2;
}

export function quizPassed(score: number, total = STEP_QUIZ_LENGTH): boolean {
  return score / total >= STEP_QUIZ_PASS / STEP_QUIZ_LENGTH;
}

/** Ateliers : 0 à 3 étoiles selon la part de réussite (0 à 1). */
export function seriesStars(ratio: number): 0 | 1 | 2 | 3 {
  if (ratio >= 0.9) return 3;
  if (ratio >= 0.7) return 2;
  if (ratio >= 0.4) return 1;
  return 0;
}

/** Affichage français : 3.5 → « 3,5 ». */
export function formatDecimal(value: number): string {
  return value.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
}
