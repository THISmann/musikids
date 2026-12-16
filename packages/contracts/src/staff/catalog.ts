import { z } from "zod";
import { IdSchema, ToneSchema } from "./common";

/**
 * Catalogue pédagogique (thème → catégorie → exercice). Lecture seule pour
 * le professeur (8.x), édité par l'administrateur (11.x).
 */

/** Ce que le simulateur de téléphone sait générer pour l'aperçu élève. */
export const PreviewSpecSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("naming"), levelId: z.string().max(20), count: z.number().int().min(3).max(8) }),
  z.object({ kind: z.literal("ear"), game: z.enum(["intervals", "chords", "notes"]) }),
  z.object({ kind: z.literal("rhythm"), lineId: z.string().max(20) }),
  z.object({ kind: z.literal("dictation"), levelId: z.string().max(20) }),
  z.object({ kind: z.literal("none") }),
]);
export type PreviewSpec = z.infer<typeof PreviewSpecSchema>;

export const ContentStatusSchema = z.enum(["published", "draft", "review", "archived"]);
export type ContentStatus = z.infer<typeof ContentStatusSchema>;

export const ThemeSchema = z.object({
  id: IdSchema,
  name: z.string().max(60),
  categories: z.array(z.object({ id: IdSchema, name: z.string().max(80) })),
});
export type Theme = z.infer<typeof ThemeSchema>;

export const CategorySummarySchema = z.object({
  id: IdSchema,
  themeId: IdSchema,
  themeName: z.string(),
  name: z.string().max(80),
  summary: z.string().max(140),
  tone: ToneSchema,
  levelsLabel: z.string().max(40),
  exerciseCount: z.number().int().nonnegative(),
  favorite: z.boolean(),
  lastGiven: z.string().max(80).nullable(),
  ages: z.tuple([z.number().int(), z.number().int()]),
  answerType: z.string().max(40),
  minutes: z.number().int().positive(),
  instruments: z.array(z.string()),
});
export type CategorySummary = z.infer<typeof CategorySummarySchema>;

export const ExerciseSchema = z.object({
  id: IdSchema,
  categoryId: IdSchema,
  level: z.number().int().min(1).max(6),
  title: z.string().max(80),
  detail: z.string().max(140),
  questions: z.number().int().positive(),
  usage: z.array(z.string()),
  preview: PreviewSpecSchema,
  status: ContentStatusSchema,
});
export type Exercise = z.infer<typeof ExerciseSchema>;

export const CategoryDetailSchema = CategorySummarySchema.extend({
  description: z.string().max(600),
  keyboard: z.string().max(60),
  version: z.number().int().positive(),
  status: ContentStatusSchema,
  exercises: z.array(ExerciseSchema),
});
export type CategoryDetail = z.infer<typeof CategoryDetailSchema>;

export const CategoryQuerySchema = z.object({
  themeId: IdSchema.optional(),
  query: z.string().max(80).optional(),
  favorites: z.boolean().optional(),
  age: z.enum(["all", "5-7", "7-9", "8-12", "10+"]).optional(),
});
