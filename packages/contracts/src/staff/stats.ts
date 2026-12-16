import { z } from "zod";
import { IdSchema, ToneSchema } from "./common";

/** Statistiques de classe (9.8) et suivi d'une feuille de route (8.4). */

export const SKILL_AXES = ["Rythme", "Intervalles", "Accords", "Lecture", "Dictée", "Chant"] as const;

export const ClassStatsSchema = z.object({
  className: z.string(),
  kpis: z.object({
    practiceMinutes: z.number(),
    practiceTrend: z.number(),
    stepsDone: z.number(),
    stepsTotal: z.number().int(),
    roadmapName: z.string(),
    onTimeRate: z.number(),
    streakDays: z.number(),
  }),
  topics: z.array(z.object({ label: z.string(), score: z.number() })),
  failed: z.array(z.object({ label: z.string(), source: z.string(), rate: z.number(), studentIds: z.array(IdSchema) })),
  students: z.array(
    z.object({
      id: IdSchema,
      firstName: z.string(),
      tone: ToneSchema,
      skills: z.array(z.number()).length(SKILL_AXES.length),
      weekMinutes: z.number().int(),
      weekDays: z.number().int(),
      score: z.number(),
    }),
  ),
  classAverage: z.array(z.number()).length(SKILL_AXES.length),
});
export type ClassStats = z.infer<typeof ClassStatsSchema>;

export const StatsQuerySchema = z.object({
  classId: IdSchema,
  period: z.enum(["month", "term", "year"]),
});

export const RoadmapStepSchema = z.object({
  n: z.number().int().positive(),
  title: z.string().max(80),
});

export const RoadmapTrackingSchema = z.object({
  roadmap: z.object({
    id: IdSchema,
    name: z.string(),
    version: z.number().int(),
    passScore: z.number().int(),
    quizLength: z.number().int(),
    steps: z.array(RoadmapStepSchema),
  }),
  className: z.string(),
  positions: z.array(
    z.object({
      step: z.number().int(),
      students: z.array(z.object({ id: IdSchema, firstName: z.string(), tone: ToneSchema, days: z.number().int() })),
    }),
  ),
  details: z.array(
    z.object({
      step: z.number().int(),
      course: z.string(),
      firstTryRate: z.number(),
      avgAttempts: z.number(),
      worstQuestion: z.string(),
      recommended: z.array(z.object({ categoryId: IdSchema, title: z.string(), subtitle: z.string() })),
    }),
  ),
});
export type RoadmapTracking = z.infer<typeof RoadmapTrackingSchema>;
