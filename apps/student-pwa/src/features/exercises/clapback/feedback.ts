import type { ClapbackResult } from "@musikids/music-core/exercises/clapback";

/** Conseil affiché selon la tendance mesurée (en avance, en retard, régulier). */
export const TENDENCY_TEXT: Record<ClapbackResult["tendency"], string> = {
  rushing: "Tu vas un peu vite : laisse le métronome te guider.",
  dragging: "Tu es un peu en retard : anticipe légèrement.",
  steady: "Bien régulier, continue comme ça !",
};
