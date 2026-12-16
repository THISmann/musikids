import type { Instrument, Level, Tone } from "../services/api/contracts/common";

/** Libellés et formats français partagés par les écrans. */

export const LEVEL_LABELS: Record<Level, string> = {
  eveil: "Éveil",
  initiation: "Initiation",
  cycle1: "Cycle 1",
  cycle2: "Cycle 2",
};

export const INSTRUMENT_LABELS: Record<Instrument, string> = {
  none: "Aucun : formation musicale",
  piano: "Piano",
  violin: "Violon",
  guitar: "Guitare",
  clarinet: "Clarinette",
  recorder: "Flûte à bec",
  percussion: "Percussions",
  voice: "Chant",
};

export const CLASS_HEX: Record<string, string> = {
  teal: "#23837D",
  peach: "#E79A6B",
  lilac: "#9C8FD8",
  sand: "#E0B04B",
  pink: "#E07D8A",
};

const dayMonth = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const weekdayDayMonth = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const shortDate = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const dateTime = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const fmt = {
  dayMonth: (t: number) => dayMonth.format(t),
  longDay: (t: number) => capitalize(weekdayDayMonth.format(t)),
  shortDate: (t: number) => shortDate.format(t),
  dateTime: (t: number) => dateTime.format(t),
  time: (t: number) => time.format(t),
  percent: (v: number) => `${String(Math.round(v))} %`,
};

/** « Aujourd'hui », « Hier », « Il y a 3 jours ». */
export function daysAgo(days: number): string {
  if (days <= 0) return "Aujourd'hui";
  if (days === 1) return "Hier";
  return `Il y a ${String(days)} jours`;
}

/** Durée relative depuis un horodatage : « il y a 2 h », « il y a 3 j ». */
export function since(t: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - t) / 60_000));
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${String(minutes)} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${String(hours)} h`;
  return `il y a ${String(Math.round(hours / 24))} j`;
}

const TONES: readonly Tone[] = ["mint", "peach", "pink", "sand", "lilac", "grey"];

/** Teinte d'avatar reçue sous forme de texte libre (canal temps réel). */
export function asTone(value: string): Tone {
  return (TONES as readonly string[]).includes(value) ? (value as Tone) : "grey";
}

export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${String(n)} ${n > 1 ? pluralForm : singular}`;
}

/** Couleur de barre selon un score (vert, orange, rouge). */
export function scoreTone(score: number): "warn" | "err" | undefined {
  if (score < 50) return "err";
  if (score < 70) return "warn";
  return undefined;
}

/** Téléchargement d'un fichier généré localement (exports CSV). */
export function downloadText(filename: string, content: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob(["\uFEFF", content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Cellule CSV sûre : guillemets doublés et neutralisation des formules (=, +, -, @). */
export function csvCell(value: string | number): string {
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  return rows.map((r) => r.map(csvCell).join(";")).join("\r\n");
}
