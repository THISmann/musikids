import { z } from "../../config/zod";

/**
 * Jours d'activité, pour la série « 🔥 5 jours » de l'accueil. Stockés
 * localement (dates seulement, aucune donnée personnelle).
 */
const KEY = "musikids.activity.v1";
const DaysSchema = z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(400);

function today(date = new Date()): string {
  return date.toLocaleDateString("sv-SE");
}

function load(): string[] {
  try {
    const parsed = DaysSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function recordActivity(): void {
  const days = load();
  const d = today();
  if (days.includes(d)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([...days, d].slice(-400)));
  } catch {
    // Stockage indisponible.
  }
}

/** Nombre de jours consécutifs jusqu'à aujourd'hui (ou hier). */
export function currentStreak(now = new Date()): number {
  const days = new Set(load());
  const cursor = new Date(now);
  if (!days.has(today(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(today(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
