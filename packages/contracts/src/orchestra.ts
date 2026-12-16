import { z } from "zod";
import { InstrumentSchema, LevelSchema } from "./staff/common";
import { ScoreSchema } from "./student/scores";

/**
 * Orchestre : l'enseignant dépose une partition MusicXML (une ou plusieurs
 * parties) et attribue une partie à chaque élève. L'élève suit sa partie et
 * l'enregistre ligne par ligne ; chaque prise porte ses mesures (de… à…),
 * indépendantes de la mise en page de l'écran.
 */
export const OrchestraIdSchema = z.string().regex(/^[a-z0-9-]{1,60}$/, "Partition invalide");
export const TakeIdSchema = z.string().regex(/^[a-z0-9-]{1,60}$/, "Prise invalide");
const StudentIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,60}$/);

/** Une prise couvre au plus une ligne : quelques mesures. */
export const MAX_TAKE_MEASURES = 16;
/** Mesures par ligne dans l'application élève. */
export const LINE_MEASURES = 4;

export const TakeMetaSchema = z
  .object({
    fromMeasure: z.number().int().min(1).max(400),
    toMeasure: z.number().int().min(1).max(400),
    durationMs: z.number().int().min(200).max(10 * 60_000),
  })
  .refine((t) => t.toMeasure >= t.fromMeasure && t.toMeasure - t.fromMeasure < MAX_TAKE_MEASURES, "Mesures invalides");
export type TakeMeta = z.infer<typeof TakeMetaSchema>;

export const TakeSchema = z.object({
  id: TakeIdSchema,
  fromMeasure: z.number().int().min(1).max(400),
  toMeasure: z.number().int().min(1).max(400),
  durationMs: z.number().int().min(0),
  createdAt: z.number().int(),
});
export type Take = z.infer<typeof TakeSchema>;

/* ---------- Élève ---------- */

export const StudentOrchestraSummarySchema = z.object({
  id: OrchestraIdSchema,
  title: z.string().min(1).max(120),
  partName: z.string().min(1).max(60),
  teacher: z.string().max(80),
  measures: z.number().int().min(1).max(400),
  /** Lignes à enregistrer (celles qui contiennent des notes). */
  lines: z.number().int().min(0).max(400),
  takes: z.number().int().min(0),
  createdAt: z.number().int(),
});
export type StudentOrchestraSummary = z.infer<typeof StudentOrchestraSummarySchema>;
export const StudentOrchestraListSchema = z.array(StudentOrchestraSummarySchema).max(200);

export const StudentOrchestraPartSchema = z.object({
  id: OrchestraIdSchema,
  title: z.string().min(1).max(120),
  partName: z.string().min(1).max(60),
  teacher: z.string().max(80),
  score: ScoreSchema,
  takes: z.array(TakeSchema).max(400),
});
export type StudentOrchestraPart = z.infer<typeof StudentOrchestraPartSchema>;

/* ---------- Enseignant ---------- */

export const OrchestraPartInfoSchema = z.object({
  index: z.number().int().min(0).max(63),
  name: z.string().min(1).max(60),
  measures: z.number().int().min(1).max(400),
  /** Lignes de LINE_MEASURES mesures qui contiennent des notes (à enregistrer). */
  lines: z.number().int().min(0).max(400),
});

export const TeacherTakeSchema = TakeSchema.extend({ studentId: StudentIdSchema });

export const TeacherOrchestraScoreSchema = z.object({
  id: OrchestraIdSchema,
  title: z.string().min(1).max(120),
  createdAt: z.number().int(),
  parts: z.array(OrchestraPartInfoSchema).min(1).max(64),
  assignments: z.array(z.object({ studentId: StudentIdSchema, part: z.number().int().min(0).max(63) })).max(500),
  takes: z.array(TeacherTakeSchema).max(5000),
});
export type TeacherOrchestraScore = z.infer<typeof TeacherOrchestraScoreSchema>;

export const OrchestraStudentSchema = z.object({
  id: StudentIdSchema,
  firstName: z.string().max(40),
  className: z.string().max(80),
  age: z.number().int().min(0).max(120),
  level: LevelSchema,
  instrument: InstrumentSchema,
});
export type OrchestraStudent = z.infer<typeof OrchestraStudentSchema>;

export const TeacherOrchestraSchema = z.object({
  scores: z.array(TeacherOrchestraScoreSchema).max(200),
  /** Élèves des classes de l'enseignant (à qui il peut attribuer une partie). */
  students: z.array(OrchestraStudentSchema).max(2000),
});
export type TeacherOrchestra = z.infer<typeof TeacherOrchestraSchema>;

export const AssignmentsRequestSchema = z.object({
  assignments: z.array(z.object({ studentId: StudentIdSchema, part: z.number().int().min(0).max(63) })).max(500),
});
export type AssignmentsRequest = z.infer<typeof AssignmentsRequestSchema>;

/** Fichier MusicXML non compressé (`.musicxml` ou `.xml`). */
export const MAX_ORCHESTRA_FILE_BYTES = 4 * 1024 * 1024;
export const OrchestraTitleSchema = z.string().trim().min(1).max(120);
