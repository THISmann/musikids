import type { Quiz } from "../../../services/api/contracts/quiz";

/** Couleurs des propositions, identiques sur le pilotage, la projection et les téléphones. */
export const CHOICE_COLORS = ["#9FD9D1", "#F7C9A9", "#F2B8B8", "#F2D58F", "#CFC7F0", "#D5E8C8"];

export function questionCount(quiz: Quiz): number {
  return quiz.blocks.reduce((n, b) => n + b.count, 0);
}

/**
 * Ouvre l'écran de projection dans une fenêtre séparée, sur la même origine.
 * Pas de `noopener` : la fenêtre doit hériter de la session de l'onglet ;
 * elle coupe elle-même son lien `window.opener` au chargement.
 */
export function openProjection(quizId: string) {
  window.open(`${import.meta.env.BASE_URL}prof/quiz/${encodeURIComponent(quizId)}/projection`, `musikids-projection-${quizId}`, "popup,width=1280,height=760");
}
