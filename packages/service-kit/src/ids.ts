import { randomBytes } from "node:crypto";

/** Identifiant public court et non devinable : `préfixe-0a1b2c3d4e5f`. */
export function newId(prefix: string): string {
  return `${prefix}-${randomBytes(6).toString("hex")}`;
}

/** Jeton aléatoire (256 bits par défaut), sûr dans une URL ou un cookie. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export const DAY_MS = 86_400_000;

export function daysSince(now: number, time: number): number {
  return Math.max(0, Math.floor((now - time) / DAY_MS));
}
