import { create } from "zustand";
import { quizPassed } from "@musikids/music-core/exercises/scoring";
import { api } from "../api";
import type { StepProgress } from "../api/contracts";
import { currentProfileId, useSession } from "../session/sessionStore";
import { db, GUEST_PROFILE } from "../storage/db";

/**
 * Progression dans les feuilles de route, « hors ligne d'abord » :
 * chaque résultat est écrit localement tout de suite, puis envoyé au
 * serveur quand c'est possible. Au chargement, les résultats locaux
 * meilleurs que ceux du serveur (obtenus hors ligne) sont renvoyés.
 */
interface ProgressState {
  byStep: Record<string, StepProgress>;
  loaded: boolean;
  load: () => Promise<void>;
  record: (stepId: string, score: number) => Promise<StepProgress>;
  /** Reprend la progression du mode découverte dans un nouveau compte. */
  adoptGuestProgress: () => Promise<void>;
  /** Oublie la progression en mémoire (déconnexion) ; elle sera relue au besoin. */
  reset: () => void;
}

function toMap(rows: StepProgress[]): Record<string, StepProgress> {
  return Object.fromEntries(rows.map((r) => [r.stepId, { stepId: r.stepId, bestScore: r.bestScore, passed: r.passed }]));
}

function merge(a: StepProgress | undefined, b: StepProgress): StepProgress {
  if (!a) return b;
  return { stepId: b.stepId, bestScore: Math.max(a.bestScore, b.bestScore), passed: a.passed || b.passed };
}

export const useProgress = create<ProgressState>()((set, get) => ({
  byStep: {},
  loaded: false,

  async load() {
    const profileId = currentProfileId();
    const local = await db.progress.where("profileId").equals(profileId).toArray();
    let byStep = toMap(local);

    if (useSession.getState().status === "authenticated") {
      try {
        const remote = toMap(await api.getProgress());
        for (const row of Object.values(byStep)) {
          if (row.bestScore > (remote[row.stepId]?.bestScore ?? -1)) {
            remote[row.stepId] = merge(remote[row.stepId], await api.saveStepResult(row.stepId, row.bestScore));
          }
        }
        byStep = Object.fromEntries(
          [...new Set([...Object.keys(byStep), ...Object.keys(remote)])].map((id) => [
            id,
            merge(byStep[id], remote[id] ?? (byStep[id] as StepProgress)),
          ]),
        );
        await db.progress.bulkPut(Object.values(byStep).map((r) => ({ ...r, profileId })));
      } catch {
        // Hors ligne : on garde la progression locale.
      }
    }
    set({ byStep, loaded: true });
  },

  async record(stepId, score) {
    const profileId = currentProfileId();
    const result = merge(get().byStep[stepId], { stepId, bestScore: score, passed: quizPassed(score) });
    await db.progress.put({ ...result, profileId });
    set({ byStep: { ...get().byStep, [stepId]: result } });
    if (useSession.getState().status === "authenticated") {
      api.saveStepResult(stepId, score).catch(() => undefined);
    }
    return result;
  },

  async adoptGuestProgress() {
    const profileId = currentProfileId();
    if (profileId === GUEST_PROFILE) return;
    const guestRows = await db.progress.where("profileId").equals(GUEST_PROFILE).toArray();
    await db.progress.bulkPut(guestRows.map((r) => ({ ...r, profileId })));
    await db.progress.where("profileId").equals(GUEST_PROFILE).delete();
  },

  reset() {
    set({ byStep: {}, loaded: false });
  },
}));
