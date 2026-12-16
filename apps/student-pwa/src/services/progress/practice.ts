import { create } from "zustand";
import { localDay, type ActivityRequest, type DailyState } from "@musikids/contracts/practice";
import { api } from "../api";
import { useSession } from "../session/sessionStore";

/**
 * Points et programme quotidien. Chaque exercice terminé, chaque leçon lue
 * est signalé au serveur, qui compte les points (une fois par jour au plus)
 * et note les exercices du programme du jour. Sans compte, rien n'est envoyé.
 */
interface PracticeState {
  daily: DailyState | null;
  status: "idle" | "loading" | "error";
  load: () => Promise<void>;
  report: (activity: ActivityRequest) => Promise<DailyState | null>;
  reset: () => void;
}

export const usePractice = create<PracticeState>()((set, get) => ({
  daily: null,
  status: "idle",

  async load() {
    if (useSession.getState().status !== "authenticated") return;
    set({ status: get().daily ? "idle" : "loading" });
    try {
      set({ daily: await api.getDaily(localDay()), status: "idle" });
    } catch {
      set({ status: "error" });
    }
  },

  async report(activity) {
    if (useSession.getState().status !== "authenticated") return null;
    try {
      const daily = await api.reportActivity(activity);
      set({ daily, status: "idle" });
      return daily;
    } catch {
      // Hors ligne : le résultat reste sur l'appareil (meilleurs scores), sans points.
      return null;
    }
  },

  reset() {
    set({ daily: null, status: "idle" });
  },
}));

function instrument() {
  return useSession.getState().profile?.instrument;
}

/** Exercice terminé (score entre 0 et 1) : points du jour, et programme quotidien s'il en fait partie. */
export function reportExercise(exerciseId: string, ratio: number): void {
  const inst = instrument();
  void usePractice.getState().report({ kind: "exercise", ref: exerciseId, ratio: Math.max(0, Math.min(1, ratio)), day: localDay(), ...(inst ? { instrument: inst } : {}) });
}

/** Leçon d'une étape lue jusqu'au bout. */
export function reportLesson(stepId: string): void {
  void usePractice.getState().report({ kind: "lesson", ref: stepId, day: localDay() });
}
