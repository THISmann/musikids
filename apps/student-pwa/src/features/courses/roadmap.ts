import { quizStars } from "@musikids/music-core/exercises/scoring";
import type { CourseModule, Step, StepProgress } from "../../services/api/contracts";

/**
 * Règles de la feuille de route : on monte du bas vers le haut, sans
 * sauter d'étape. Une étape se débloque quand la précédente est réussie
 * (7/10). En mode découverte, seules les étapes gratuites sont ouvertes.
 */
export type StepState = "done" | "current" | "locked" | "account";

export function currentStepNumber(module: CourseModule, progress: Record<string, StepProgress>): number {
  const firstOpen = module.steps.find((s) => !progress[s.id]?.passed);
  return firstOpen ? firstOpen.number : module.totalSteps + 1;
}

export function stepState(step: Step, module: CourseModule, progress: Record<string, StepProgress>, guest: boolean): StepState {
  if (progress[step.id]?.passed) return "done";
  if (step.number !== currentStepNumber(module, progress)) return "locked";
  return guest && !step.free ? "account" : "current";
}

export function moduleStars(module: CourseModule, progress: Record<string, StepProgress>): number {
  return module.steps.reduce((sum, s) => {
    const p = progress[s.id];
    return p?.passed ? sum + quizStars(p.bestScore, 10) : sum;
  }, 0);
}

export function totalStars(modules: readonly CourseModule[], progress: Record<string, StepProgress>): number {
  return modules.reduce((sum, m) => sum + moduleStars(m, progress), 0);
}

/** Module à reprendre : celui dont la route est la plus avancée sans être finie. */
export function moduleToResume(modules: readonly CourseModule[], progress: Record<string, StepProgress>): CourseModule | undefined {
  return [...modules]
    .filter((m) => currentStepNumber(m, progress) <= m.totalSteps)
    .sort((a, b) => currentStepNumber(b, progress) - currentStepNumber(a, progress))[0];
}
