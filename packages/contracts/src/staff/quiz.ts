import { z } from "zod";
import { IdSchema, text, TimestampSchema } from "./common";

/** Quiz en direct : composition, salle d'attente, pilotage, projection (9.4 à 9.7). */

export const BlockIconSchema = z.enum(["headphones", "music", "edit", "hash", "check", "users"]);

export const QuizBlockSchema = z.object({
  id: IdSchema,
  sourceId: IdSchema,
  kind: z.enum(["interval", "duration", "naming", "dictation", "clapback", "truefalse", "canon"]),
  icon: BlockIconSchema,
  title: z.string().max(80),
  detail: z.string().max(140),
  count: z.number().int().min(1).max(5),
  seconds: z.number().int().min(10).max(120),
  points: z.number().int().min(50).max(500),
});
export type QuizBlock = z.infer<typeof QuizBlockSchema>;

export const QuizStatusSchema = z.enum(["draft", "scheduled", "open", "live", "done"]);

export const QuizSettingsSchema = z.object({
  mode: z.enum(["individual", "team"]),
  teamAnswer: z.enum(["captain", "vote", "unanimous"]),
  teams: z.enum(["permanent", "auto", "manual"]),
  sound: z.enum(["devices", "teacher"]),
  speedBonus: z.boolean(),
  intermediateRanking: z.boolean(),
});
export type QuizSettings = z.infer<typeof QuizSettingsSchema>;

export const QuizSchema = z.object({
  id: IdSchema,
  classId: IdSchema,
  className: z.string(),
  title: z.string().max(80),
  status: QuizStatusSchema,
  scheduledAt: TimestampSchema.nullable(),
  settings: QuizSettingsSchema,
  blocks: z.array(QuizBlockSchema).max(20),
});
export type Quiz = z.infer<typeof QuizSchema>;

export const QuizSourceSchema = z.object({
  id: IdSchema,
  title: z.string(),
  subtitle: z.string(),
  kind: QuizBlockSchema.shape.kind,
});
export type QuizSource = z.infer<typeof QuizSourceSchema>;

export const QuizUpdateSchema = z.object({
  quizId: IdSchema,
  title: text(80, 2).optional(),
  settings: QuizSettingsSchema.optional(),
  blocks: z.array(QuizBlockSchema).max(20).optional(),
  scheduledAt: TimestampSchema.nullable().optional(),
});

/* ---------- Temps réel (canal du professeur) ---------- */

export const LiveChoiceSchema = z.object({ id: z.string().max(20), label: z.string().max(40), correct: z.boolean() });

export const LiveQuestionSchema = z.object({
  index: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  kind: QuizBlockSchema.shape.kind,
  kindLabel: z.string(),
  prompt: z.string().max(140),
  hint: z.string().max(140),
  choices: z.array(LiveChoiceSchema).max(6),
  figure: z.enum(["n-q", "n-h", "n-w", "n-8"]).nullable(),
  /** Notes à lire sur une portée (notation « E4 »). */
  staff: z.object({ clef: z.enum(["treble", "bass"]), notes: z.array(z.string().regex(/^[A-G][1-7]$/)).max(8) }).nullable(),
  /** Sons des questions d'écoute : groupes de notes MIDI joués l'un après l'autre. */
  audio: z.array(z.array(z.number().int().min(21).max(108)).max(4)).max(12).nullable(),
  seconds: z.number().int(),
  points: z.number().int(),
});
export type LiveQuestion = z.infer<typeof LiveQuestionSchema>;

export const LiveStudentSchema = z.object({
  id: IdSchema,
  firstName: z.string(),
  tone: z.string(),
  teamId: IdSchema.nullable(),
  presence: z.enum(["absent", "loading", "ready", "disconnected"]),
  loading: z.number().min(0).max(100),
  answer: z.object({ label: z.string(), correct: z.boolean(), ms: z.number() }).nullable(),
  score: z.number().int(),
});
export type LiveStudent = z.infer<typeof LiveStudentSchema>;

export const LiveTeamSchema = z.object({
  id: IdSchema,
  name: z.string(),
  color: z.string(),
  status: z.enum(["thinking", "proposals", "vote", "validated"]),
  proposals: z.number().int(),
  score: z.number().int(),
  feed: z.array(z.object({ author: z.string(), text: z.string() })).max(20),
});
export type LiveTeam = z.infer<typeof LiveTeamSchema>;

export const LiveStateSchema = z.object({
  quizId: IdSchema,
  phase: z.enum(["lobby", "countdown", "question", "paused", "reveal", "finished"]),
  question: LiveQuestionSchema.nullable(),
  /** Fin de la question, en heure serveur (timer synchronisé). */
  endsAt: TimestampSchema.nullable(),
  /** Temps restant figé pendant une pause. */
  pausedRemainingMs: z.number().nullable(),
  students: z.array(LiveStudentSchema),
  teams: z.array(LiveTeamSchema),
  clockSpreadMs: z.number(),
});
export type LiveState = z.infer<typeof LiveStateSchema>;

export type LiveCommand = "start" | "pause" | "resume" | "reveal" | "skip" | "next" | "end";
