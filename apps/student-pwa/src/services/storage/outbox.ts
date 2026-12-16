import { create } from "zustand";
import { api, isApiError } from "../api";
import type { Submission } from "../api/contracts";
import { currentProfileId } from "../session/sessionStore";
import { db } from "./db";

/**
 * File d'envoi différé des devoirs (cahier des charges : « rendu possible
 * hors ligne »). Un devoir est d'abord écrit dans IndexedDB, puis envoyé ;
 * en cas d'échec réseau il reste dans la file et repart au retour en ligne.
 */
const MAX_ATTEMPTS = 8;

interface OutboxState {
  pending: number;
  refresh: () => Promise<void>;
}

export const useOutbox = create<OutboxState>()((set) => ({
  pending: 0,
  async refresh() {
    set({ pending: await db.outbox.where("profileId").equals(currentProfileId()).count() });
  },
}));

export async function enqueueSubmission(submission: Submission, recording?: Blob): Promise<"sent" | "queued"> {
  const id = await db.outbox.add({
    profileId: currentProfileId(),
    submission,
    ...(recording ? { recording } : {}),
    createdAt: Date.now(),
    attempts: 0,
  });
  const sent = id !== undefined && (await trySend(id));
  await useOutbox.getState().refresh();
  return sent ? "sent" : "queued";
}

async function trySend(id: number): Promise<boolean> {
  const row = await db.outbox.get(id);
  if (!row) return true;
  if (!navigator.onLine) return false;
  try {
    await api.submitHomework(row.submission, row.recording);
    await db.outbox.delete(id);
    return true;
  } catch (error) {
    // Une erreur de validation ne se corrigera pas en réessayant.
    if (isApiError(error, "validation") || row.attempts + 1 >= MAX_ATTEMPTS) {
      await db.outbox.delete(id);
    } else {
      await db.outbox.update(id, { attempts: row.attempts + 1 });
    }
    return false;
  }
}

let flushing = false;

export async function flushOutbox(): Promise<void> {
  if (flushing || !navigator.onLine) return;
  flushing = true;
  try {
    const rows = await db.outbox.where("profileId").equals(currentProfileId()).sortBy("createdAt");
    for (const row of rows) if (row.id !== undefined) await trySend(row.id);
  } finally {
    flushing = false;
    await useOutbox.getState().refresh();
  }
}

/** À appeler une fois au démarrage : envoie la file au retour du réseau. */
export function startOutboxSync(): () => void {
  const onOnline = () => void flushOutbox();
  window.addEventListener("online", onOnline);
  void flushOutbox();
  return () => window.removeEventListener("online", onOnline);
}
