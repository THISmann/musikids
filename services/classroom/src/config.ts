import { commonEnv, dbEnv, loadEnv } from "@musikids/service-kit/config";
import { z } from "zod";

export const classroomEnv = {
  ...commonEnv,
  ...dbEnv,
  IDENTITY_URL: z.url(),
  CONTENT_URL: z.url(),
  PROGRESS_URL: z.url(),
  AUDIT_URL: z.url(),
  /** Taille maximale d'un enregistrement audio rendu par un élève. */
  MAX_RECORDING_BYTES: z.coerce.number().int().min(1024).max(50 * 1024 * 1024).default(20 * 1024 * 1024),
};

export type ClassroomConfig = ReturnType<typeof loadClassroomConfig>;

export function loadClassroomConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv(classroomEnv, env);
}
