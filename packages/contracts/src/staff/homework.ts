import { z } from "zod";
import { IdSchema, text, TimestampSchema, ToneSchema } from "./common";

/** Devoirs, affectation depuis le catalogue, correction et résultats (8.3, 9.1 à 9.3). */

export const AssignFormSchema = z.enum(["homework", "live", "team", "recording", "workshop"]);
export type AssignForm = z.infer<typeof AssignFormSchema>;

export const AssignItemSchema = z.object({
  type: z.enum(["category", "exercise", "course"]),
  id: IdSchema,
});
export type AssignItem = z.infer<typeof AssignItemSchema>;

export const AssignRequestSchema = z
  .object({
    items: z.array(AssignItemSchema).min(1).max(10),
    levels: z.array(z.number().int().min(1).max(6)).min(1).max(6),
    questionCount: z.number().int().min(5).max(20),
    freeze: z.boolean(),
    form: AssignFormSchema,
    classId: IdSchema,
    groupId: IdSchema.nullable(),
    publishAt: TimestampSchema,
    dueAt: TimestampSchema,
    attempts: z.number().int().min(1).max(3),
    keep: z.enum(["best", "last"]),
    scale: z.enum(["stars", "percent", "none"]),
    instructions: text(300),
    voiceInstruction: z.boolean(),
    draft: z.boolean(),
  })
  .refine((r) => r.dueAt > r.publishAt, { message: "L'échéance doit suivre la publication", path: ["dueAt"] });
export type AssignRequest = z.infer<typeof AssignRequestSchema>;

export const HomeworkStatusSchema = z.enum(["active", "scheduled", "done", "draft"]);
export type HomeworkStatus = z.infer<typeof HomeworkStatusSchema>;

export const HomeworkKindSchema = z.enum(["exercise", "category", "course", "series", "recording", "photo"]);
export type HomeworkKind = z.infer<typeof HomeworkKindSchema>;

export const HomeworkSchema = z.object({
  id: IdSchema,
  title: z.string().max(100),
  subtitle: z.string().max(120),
  kind: HomeworkKindSchema,
  classId: IdSchema,
  audienceLabel: z.string().max(80),
  publishAt: TimestampSchema,
  dueAt: TimestampSchema,
  submitted: z.number().int().nonnegative(),
  expected: z.number().int().nonnegative(),
  toCorrect: z.number().int().nonnegative(),
  autoCorrected: z.boolean(),
  status: HomeworkStatusSchema,
  hasResults: z.boolean(),
});
export type Homework = z.infer<typeof HomeworkSchema>;

export const HomeworkListSchema = z.object({
  items: z.array(HomeworkSchema),
  counts: z.record(HomeworkStatusSchema, z.number().int()),
});

export const SkillValueSchema = z.enum(["acquired", "progress", "not"]);
export type SkillValue = z.infer<typeof SkillValueSchema>;

export const CorrectionSchema = z.object({
  id: IdSchema,
  homeworkId: IdSchema,
  homeworkTitle: z.string(),
  className: z.string(),
  studentId: IdSchema,
  firstName: z.string(),
  tone: ToneSchema,
  kind: z.enum(["audio", "photo"]),
  submittedAt: TimestampSchema,
  durationSec: z.number().int().nonnegative(),
  late: z.boolean(),
  device: z.string(),
  attempt: z.number().int().positive(),
  attemptsAllowed: z.number().int().positive(),
  instructions: z.string(),
  /** Mélodie de référence jouée par le lecteur de démonstration. */
  melody: z.string().max(40),
  analysis: z.object({ pitch: z.number(), tempo: z.number(), warning: z.string().nullable() }).nullable(),
  skills: z.array(z.string().max(40)).max(5),
  status: z.enum(["pending", "published", "redo"]),
});
export type Correction = z.infer<typeof CorrectionSchema>;

export const CorrectionQueueSchema = z.object({
  pending: z.array(CorrectionSchema),
  doneCount: z.number().int(),
});

export const CorrectionPublishSchema = z.object({
  correctionId: IdSchema,
  skills: z.record(z.string().max(40), SkillValueSchema),
  stars: z.number().int().min(0).max(5),
  comment: text(600),
  voiceCommentSec: z.number().int().min(0).max(120),
  outcome: z.enum(["published", "redo"]),
});
export type CorrectionPublish = z.infer<typeof CorrectionPublishSchema>;

export const CellSchema = z.enum(["ok", "partial", "wrong"]).nullable();
export type Cell = z.infer<typeof CellSchema>;

export const ResultsSchema = z.object({
  homework: HomeworkSchema,
  levelId: z.string(),
  kpis: z.object({ average: z.number(), worstNote: z.string(), avgMinutes: z.number() }),
  rows: z.array(
    z.object({
      studentId: IdSchema,
      firstName: z.string(),
      tone: ToneSchema,
      cells: z.array(CellSchema),
      score: z.number(),
      overrides: z.record(z.string(), z.object({ score: z.number().int(), reason: z.string() })),
    }),
  ),
  insight: z.string(),
});
export type Results = z.infer<typeof ResultsSchema>;

export const OverrideSchema = z.object({
  homeworkId: IdSchema,
  studentId: IdSchema,
  question: z.number().int().min(0).max(30),
  score: z.number().int().min(0).max(8),
  reason: text(200, 3),
});
