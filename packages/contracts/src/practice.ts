import { z } from "zod";
import { InstrumentSchema, LevelSchema, type Instrument } from "./staff/common";

/**
 * Points et pratique quotidienne.
 *
 * Points : chaque activité rapporte des points une fois par jour au plus
 * (le meilleur résultat du jour compte), pour qu'on ne puisse pas les
 * accumuler en refaisant dix fois le même exercice.
 *  - exercice d'atelier : 1 point par dixième réussi (0 à 10) ;
 *  - leçon lue : 5 points, une seule fois par leçon ;
 *  - quiz d'étape : son score (0 à 10), et 20 points la première fois qu'il est réussi ;
 *  - exercice du programme quotidien : 5 points, plus 1 point par cinquième réussi (5 à 10) ;
 *  - programme quotidien terminé : 15 points de bonus.
 *
 * Le programme quotidien dépend de l'instrument de l'élève et du jour : il
 * est calculé de la même façon dans l'application et sur le serveur.
 */

export const DaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Jour invalide");
export const ActivityRefSchema = z.string().regex(/^[a-z0-9:-]{1,60}$/, "Activité invalide");

export const POINTS = { lesson: 5, quizPass: 20, dailyBase: 5, dailyBonus: 15 } as const;

export const exercisePoints = (ratio: number) => Math.round(Math.max(0, Math.min(1, ratio)) * 10);
export const dailyPoints = (ratio: number) => POINTS.dailyBase + Math.round(Math.max(0, Math.min(1, ratio)) * 5);

/* ---------- Programme quotidien ---------- */

export type DailyKind = "reading" | "rhythm" | "ear" | "play";

export interface DailyItem {
  /** Identifiant de l'exercice (celui des ateliers), ou `play` pour la pratique de l'instrument. */
  readonly ref: string;
  readonly kind: DailyKind;
  readonly title: string;
  readonly subtitle: string;
  readonly path: string;
}

const EXERCISES: Record<string, Omit<DailyItem, "kind">> = {
  "name-treble": { ref: "name-treble", title: "Lecture de notes", subtitle: "Clé de sol", path: "/exercice/lecture-notes?clef=treble" },
  "name-bass": { ref: "name-bass", title: "Lecture de notes", subtitle: "Clé de fa", path: "/exercice/lecture-notes?clef=bass" },
  clap1: { ref: "clap1", title: "Clapback", subtitle: "Écoute et frappe le rythme", path: "/exercice/clapback?card=1" },
  rdict: { ref: "rdict", title: "Dictée rythmique", subtitle: "Écoute, puis choisis le rythme", path: "/exercice/dictee-rythmique" },
  rread: { ref: "rread", title: "Lecture rythmique", subtitle: "À vue, avec métronome", path: "/exercice/clapback?card=1&mode=sight" },
  clap2: { ref: "clap2", title: "Clapback deux mains", subtitle: "Coordination", path: "/exercice/clapback-deux-mains" },
  intervals: { ref: "intervals", title: "Oreille", subtitle: "Quel intervalle ?", path: "/exercice/oreille/intervals" },
  notes: { ref: "notes", title: "Oreille", subtitle: "Quelle note ?", path: "/exercice/oreille/notes" },
  chords: { ref: "chords", title: "Oreille", subtitle: "Majeur ou mineur ?", path: "/exercice/oreille/chords" },
  dictation: { ref: "dictation", title: "Dictée mélodique", subtitle: "Clé de sol, 3 ou 4 notes", path: "/exercice/dictee" },
};

/** Nom lisible d'une activité (exercice, étape) pour l'historique des points. */
export function activityLabel(ref: string): string {
  if (ref === "play") return "Pratique de l'instrument";
  if (ref === "programme") return "Programme complet";
  const exercise = EXERCISES[ref];
  if (exercise) return `${exercise.title} · ${exercise.subtitle}`;
  const step = /^([a-z]+)-(\d+)$/.exec(ref);
  if (step) return `${(step[1] ?? "").charAt(0).toUpperCase()}${(step[1] ?? "").slice(1)} · étape ${step[2] ?? ""}`;
  return ref;
}

/** Conseils de la pratique de l'instrument : un par jour, en tournant. */
export const PLAY_ROUTINES: Record<Instrument, readonly string[]> = {
  piano: ["Gamme de Do majeur, main droite puis main gauche, au métronome", "Accords Do, Fa, Sol à la main gauche, mélodie à la main droite", "Arpèges de Do et de Sol, lentement et régulièrement", "Ton morceau du moment, mains séparées puis ensemble"],
  violin: ["Cordes à vide, archets longs et réguliers", "Gamme de Ré majeur, une note par archet", "Gamme de Sol majeur en détaché au métronome", "Ton morceau du moment, lentement puis au tempo"],
  guitar: ["Accords Do, Sol, Ré : change d'accord au métronome", "Gamme de Do majeur sur deux cordes", "Arpèges en pouce-index-majeur sur Do et Sol", "Ton morceau du moment, lentement puis au tempo"],
  clarinet: ["Notes longues dans le grave, son stable", "Gamme de Fa majeur, détaché puis lié", "Passage du registre (Si-Do) lentement", "Ton morceau du moment, lentement puis au tempo"],
  recorder: ["Notes longues : souffle doux et régulier", "Gamme de Do majeur, en détachant avec « tu »", "Sol-La-Si-Do-Ré en montant et descendant", "Ton morceau du moment, lentement puis au tempo"],
  percussion: ["Coups simples main droite/main gauche au métronome", "Roulements lents puis plus rapides", "Rythme croche-deux doubles à 70 puis 90", "Ton morceau du moment, avec le métronome"],
  voice: ["Respiration et sirènes douces pour chauffer la voix", "Gamme de Do majeur chantée sur « la »", "Arpège Do-Mi-Sol-Do chanté juste", "Ton chant du moment, avec le métronome"],
  none: ["Chante la gamme de Do majeur avec le métronome", "Frappe la pulsation et chante une comptine", "Chante Do-Mi-Sol-Do en écoutant bien", "Choisis un morceau et chante-le en suivant la pulsation"],
};

export const PLAY_MINUTES: Record<Instrument, number> = { piano: 10, violin: 10, guitar: 10, clarinet: 10, recorder: 8, percussion: 8, voice: 8, none: 5 };

function dayNumber(day: string): number {
  return Math.floor(Date.parse(`${day}T12:00:00Z`) / 86_400_000);
}

const pick = <T>(list: readonly T[], n: number): T => list[((n % list.length) + list.length) % list.length] as T;

/** Programme du jour : lecture, rythme, oreille, puis l'instrument (toujours dans cet ordre). */
export function dailyPlan(instrument: Instrument, day: string): DailyItem[] {
  const n = dayNumber(day);
  const reading = instrument === "piano" ? pick(["name-treble", "name-bass"], n) : instrument === "percussion" ? "rread" : "name-treble";
  const rhythm = pick(instrument === "percussion" ? ["clap1", "clap2", "rdict"] : ["clap1", "rdict", "rread"], n);
  const ear = pick(["intervals", "notes", "chords", "dictation"], n);
  const item = (ref: string, kind: DailyKind): DailyItem => ({ ...(EXERCISES[ref] as Omit<DailyItem, "kind">), kind });
  const routine = pick(PLAY_ROUTINES[instrument], n);
  return [
    item(reading, "reading"),
    item(rhythm, "rhythm"),
    item(ear, "ear"),
    { ref: "play", kind: "play", title: "Pratique de l'instrument", subtitle: `${String(PLAY_MINUTES[instrument])} min · ${routine}`, path: "/quotidien/jouer" },
  ];
}

/** Jour local au format AAAA-MM-JJ. */
export function localDay(date = new Date()): string {
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/* ---------- Requêtes de l'élève ---------- */

export const ActivityRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("exercise"), ref: ActivityRefSchema, ratio: z.number().min(0).max(1), day: DaySchema, instrument: InstrumentSchema.optional() }),
  z.object({ kind: z.literal("lesson"), ref: ActivityRefSchema, day: DaySchema }),
  z.object({ kind: z.literal("play"), day: DaySchema, instrument: InstrumentSchema, minutes: z.number().int().min(1).max(120), ratio: z.number().min(0).max(1) }),
]);
export type ActivityRequest = z.infer<typeof ActivityRequestSchema>;

export const PointsEventSchema = z.object({ kind: z.string().max(20), ref: z.string().max(60), points: z.number().int(), at: z.number().int() });

export const PointsSummarySchema = z.object({
  total: z.number().int().min(0),
  today: z.number().int().min(0),
  week: z.number().int().min(0),
  recent: z.array(PointsEventSchema).max(20),
});
export type PointsSummary = z.infer<typeof PointsSummarySchema>;

export const DailyEntrySchema = z.object({ ref: z.string().max(60), score: z.number().min(0).max(1), minutes: z.number().int().min(0), at: z.number().int() });
export type DailyEntry = z.infer<typeof DailyEntrySchema>;

export const DailyDaySchema = z.object({ day: DaySchema, done: z.number().int().min(0), total: z.number().int().min(0), score: z.number().min(0).max(1), minutes: z.number().int().min(0) });
export type DailyDay = z.infer<typeof DailyDaySchema>;

export const DailyStateSchema = z.object({
  day: DaySchema,
  entries: z.array(DailyEntrySchema).max(20),
  /** Jours de pratique, du plus ancien au plus récent (30 jours au plus). */
  history: z.array(DailyDaySchema).max(60),
  /** Jours consécutifs avec au moins un exercice du programme, jusqu'à aujourd'hui (ou hier). */
  streak: z.number().int().min(0),
  points: PointsSummarySchema,
});
export type DailyState = z.infer<typeof DailyStateSchema>;

export const DAILY_ITEMS = 4;

/** Série de jours consécutifs jusqu'à `today` (ou la veille si rien encore aujourd'hui). */
export function streakOf(days: Iterable<string>, today: string): number {
  const set = new Set(days);
  let n = dayNumber(today);
  const toDay = (d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10);
  if (!set.has(toDay(n))) n--;
  let streak = 0;
  while (set.has(toDay(n))) {
    streak++;
    n--;
  }
  return streak;
}

/* ---------- Interne (progress → classroom) et enseignant ---------- */

export const PracticeQuerySchema = z.object({ ids: z.array(z.string().regex(/^[A-Za-z0-9_-]{1,60}$/)).max(500), today: DaySchema });

export const PracticeStatsSchema = z.object({
  points: z.number().int().min(0),
  weekPoints: z.number().int().min(0),
  streak: z.number().int().min(0),
  /** 14 derniers jours, du plus ancien au plus récent (jours sans pratique compris). */
  days: z.array(DailyDaySchema).max(14),
  /** Moyenne des exercices du programme sur 14 jours, par catégorie. */
  byKind: z.record(z.string(), z.number().min(0).max(1)),
  lastAt: z.number().int().nullable(),
});
export type PracticeStats = z.infer<typeof PracticeStatsSchema>;
export const PracticeResultSchema = z.object({ students: z.record(z.string(), PracticeStatsSchema) });

export const TeacherPracticeSchema = z.object({
  today: DaySchema,
  students: z.array(
    z.object({
      id: z.string(),
      firstName: z.string(),
      className: z.string(),
      age: z.number().int(),
      level: LevelSchema,
      instrument: InstrumentSchema,
      stats: PracticeStatsSchema,
    }),
  ),
});
export type TeacherPractice = z.infer<typeof TeacherPracticeSchema>;

/** Catégorie d'un exercice du programme (pour les moyennes de l'enseignant). */
export function dailyKindOf(ref: string): DailyKind {
  if (ref === "play") return "play";
  if (ref.startsWith("name-")) return "reading";
  if (["intervals", "notes", "chords", "dictation"].includes(ref)) return "ear";
  return "rhythm";
}
