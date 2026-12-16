import { commonEnv, dbEnv, loadEnv } from "@musikids/service-kit/config";
import { z } from "zod";

export const contentEnv = {
  ...commonEnv,
  ...dbEnv,
  AUDIT_URL: z.url(),
};

export type ContentConfig = ReturnType<typeof loadContentConfig>;

export function loadContentConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv(contentEnv, env);
}
