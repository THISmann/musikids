const DAY = 86_400_000;

/** Échéance lisible par un enfant : « Demain », « Reste 2 jours », « Lundi »… */
export function dueLabel(dueAt: number | null, now = Date.now()): string {
  if (dueAt === null) return "";
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const days = Math.floor((dueAt - start.getTime()) / DAY);
  if (days < 0) return "En retard";
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return "Demain";
  if (days <= 3) return `Reste ${days} jours`;
  const weekday = new Date(dueAt).toLocaleDateString("fr-FR", { weekday: "long" });
  return weekday.charAt(0).toUpperCase() + weekday.slice(1);
}

export function relativeTime(at: number, now = Date.now()): string {
  const minutes = Math.round((now - at) / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  return `il y a ${Math.round(hours / 24)} j`;
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? "s" : ""}`;
}
