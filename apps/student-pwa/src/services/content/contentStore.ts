import { create } from "zustand";
import type { ScoreSummary } from "@musikids/contracts/student/scores";
import { api } from "../api";
import type { AppNotification, Classroom, Curriculum, WorkshopTheme } from "../api/contracts";

/**
 * Cache mémoire des contenus et de la classe. Chaque ressource est chargée
 * une fois par session ; `reload` force un rafraîchissement.
 */
type Status = "idle" | "loading" | "ready" | "error";

interface Resource<T> {
  data: T | null;
  status: Status;
}

interface ContentState {
  curriculum: Resource<Curriculum>;
  workshops: Resource<WorkshopTheme[]>;
  scores: Resource<ScoreSummary[]>;
  classes: Resource<Classroom[]>;
  notifications: Resource<AppNotification[]>;
  loadCurriculum: (force?: boolean) => Promise<void>;
  loadWorkshops: (force?: boolean) => Promise<void>;
  loadScores: (force?: boolean) => Promise<void>;
  loadClasses: (force?: boolean) => Promise<void>;
  reset: () => void;
}

const empty = { data: null, status: "idle" as Status };

export const useContent = create<ContentState>()((set, get) => {
  async function load<K extends "curriculum" | "workshops" | "scores" | "classes" | "notifications">(
    key: K,
    fetcher: () => Promise<NonNullable<ContentState[K]["data"]>>,
    force: boolean,
  ) {
    const current = get()[key];
    if (!force && (current.status === "loading" || current.status === "ready")) return;
    set({ [key]: { data: current.data, status: "loading" } } as Partial<ContentState>);
    try {
      const data = await fetcher();
      set({ [key]: { data, status: "ready" } } as Partial<ContentState>);
    } catch {
      set({ [key]: { data: current.data, status: "error" } } as Partial<ContentState>);
    }
  }

  return {
    curriculum: empty,
    workshops: empty,
    scores: empty,
    classes: empty,
    notifications: empty,
    loadCurriculum: (force = false) => load("curriculum", () => api.getCurriculum(), force),
    loadWorkshops: (force = false) => load("workshops", () => api.getWorkshops(), force),
    loadScores: (force = false) => load("scores", () => api.getScores(), force),
    loadClasses: async (force = false) => {
      await Promise.all([load("classes", () => api.getClasses(), force), load("notifications", () => api.getNotifications(), force)]);
    },
    reset: () => set({ classes: empty, notifications: empty }),
  };
});
