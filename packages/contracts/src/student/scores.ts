import { z } from "zod";

/**
 * Partitions lues par le service `scores` dans des fichiers MusicXML, déjà
 * converties pour l'affichage : le navigateur n'analyse jamais de XML reçu.
 * Positions et durées en noires.
 */
export const ScoreIdSchema = z.string().regex(/^[a-z0-9-]{1,60}$/, "Partition invalide");

const Quarters = z.number().min(0).max(64);
const TimeSchema = z.object({ beats: z.number().int().min(1).max(24), beatType: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8), z.literal(16)]) });

export const ScoreNoteSchema = z.object({
  at: Quarters,
  quarters: Quarters.gt(0),
  type: z.enum(["whole", "half", "quarter", "eighth", "16th", "32nd"]),
  dots: z.number().int().min(0).max(2),
  pitch: z
    .object({ step: z.enum(["C", "D", "E", "F", "G", "A", "B"]), alter: z.number().int().min(-2).max(2), octave: z.number().int().min(0).max(9) })
    .nullable(),
  accidental: z.enum(["sharp", "flat", "natural"]).optional(),
  fermata: z.boolean().optional(),
  tieStart: z.boolean().optional(),
  tieStop: z.boolean().optional(),
  triplet: z.boolean().optional(),
});

export const ScoreMeasureSchema = z.object({
  number: z.number().int().min(0),
  quarters: Quarters.gt(0),
  notes: z.array(ScoreNoteSchema).max(128),
  entries: z.array(z.object({ voice: z.number().int().min(1).max(9), at: Quarters })).max(9),
  time: TimeSchema.optional(),
  fifths: z.number().int().min(-7).max(7).optional(),
  repeatStart: z.boolean().optional(),
  repeatEnd: z.boolean().optional(),
});

export const ScoreSchema = z.object({
  id: ScoreIdSchema,
  title: z.string().min(1).max(120),
  number: z.string().max(12).optional(),
  composer: z.string().max(80).optional(),
  source: z.string().max(160).optional(),
  /** Noires par minute. */
  tempo: z.number().min(30).max(260),
  clef: z.enum(["treble", "bass"]),
  measures: z.array(ScoreMeasureSchema).min(1).max(400),
});
export type ScoreDocument = z.infer<typeof ScoreSchema>;

export const ScoreSummarySchema = z.object({
  id: ScoreIdSchema,
  title: z.string().min(1).max(120),
  number: z.string().max(12).optional(),
  composer: z.string().max(80).optional(),
  voices: z.number().int().min(1).max(9),
  measures: z.number().int().min(1).max(400),
  time: TimeSchema,
});
export type ScoreSummary = z.infer<typeof ScoreSummarySchema>;
export const ScoreSummariesSchema = z.array(ScoreSummarySchema).max(1000);
