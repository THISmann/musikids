import Dexie, { type EntityTable } from "dexie";
import type { StepProgress, Submission } from "../api/contracts";

/**
 * Base locale de l'application (IndexedDB) :
 * - `progress` : progression hors ligne, y compris en mode découverte ;
 * - `bests` : meilleurs scores des ateliers ;
 * - `outbox` : devoirs rendus hors ligne, envoyés au retour du réseau.
 *
 * Aucune donnée d'authentification n'y est stockée.
 */
export interface LocalProgressRow extends StepProgress {
  /** Identifiant du profil, ou « guest » en mode découverte. */
  profileId: string;
}

export interface BestRow {
  profileId: string;
  exerciseId: string;
  best: number;
  stars: number;
}

export interface OutboxRow {
  id?: number;
  profileId: string;
  submission: Submission;
  recording?: Blob;
  createdAt: number;
  attempts: number;
}

export class AppDb extends Dexie {
  progress!: Dexie.Table<LocalProgressRow, [string, string]>;
  bests!: Dexie.Table<BestRow, [string, string]>;
  outbox!: EntityTable<OutboxRow, "id">;

  constructor() {
    super("musikids");
    this.version(1).stores({
      progress: "[profileId+stepId], profileId",
      bests: "[profileId+exerciseId], profileId",
      outbox: "++id, profileId, createdAt",
    });
  }
}

export const db = new AppDb();

export const GUEST_PROFILE = "guest";
