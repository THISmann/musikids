import { z } from "zod";
import { AssignItemSchema } from "./staff/homework";
import { IdSchema, InstrumentSchema, LevelSchema, StudentCodeSchema, TimestampSchema, ToneSchema } from "./staff/common";
import { QuizSchema } from "./staff/quiz";
import { RoadmapTrackingSchema } from "./staff/stats";

/**
 * Contrats des routes internes (`/internal/*`) entre microservices. Ces
 * routes ne sont jamais exposées par la passerelle ; elles exigent le
 * secret partagé `x-internal-token`.
 */

const Ids = z.array(IdSchema).max(2000);

/* ---------- identity ---------- */

export const StudentInfoSchema = z.object({
  id: IdSchema,
  code: StudentCodeSchema,
  firstName: z.string().max(40),
  age: z.number().int(),
  tone: ToneSchema,
  instrument: InstrumentSchema,
  level: LevelSchema,
  registeredAt: TimestampSchema,
  parentValidated: z.boolean(),
  device: z.string().max(40).nullable(),
});
export type StudentInfo = z.infer<typeof StudentInfoSchema>;

export const StudentQuerySchema = z.object({ ids: Ids.optional(), code: StudentCodeSchema.optional() });
export const StudentsResultSchema = z.object({ students: z.array(StudentInfoSchema) });

export const StaffInfoSchema = z.object({
  id: IdSchema,
  role: z.enum(["teacher", "admin"]),
  status: z.enum(["active", "invited", "suspended", "deleted"]),
  email: z.email(),
  firstName: z.string(),
  lastName: z.string(),
  displayName: z.string(),
  name: z.string(),
  tone: ToneSchema,
});
export type StaffInfo = z.infer<typeof StaffInfoSchema>;

export const StaffQuerySchema = z.object({ ids: Ids.optional(), email: z.email().max(254).optional() });
export const StaffResultSchema = z.object({ staff: z.array(StaffInfoSchema) });

/* ---------- progress ---------- */

export const ProgressSummarySchema = z.object({
  step: z.number().int().min(1),
  lastActivityAt: TimestampSchema,
  skills: z.array(z.number()).length(6),
  weekMinutes: z.number().int(),
  weekDays: z.number().int(),
});
export type ProgressSummary = z.infer<typeof ProgressSummarySchema>;

export const ProgressQuerySchema = z.object({ ids: Ids });
export const ProgressResultSchema = z.object({ students: z.record(z.string(), ProgressSummarySchema) });

/* ---------- content ---------- */

export const RoadmapInfoResultSchema = z.object({ roadmaps: z.record(z.string(), z.object({ name: z.string(), steps: z.number().int() })) });

export const AssignResolveSchema = z.object({ teacherId: IdSchema, className: z.string().max(60), items: z.array(AssignItemSchema).min(1).max(10) });
export const AssignResolvedSchema = z.object({ names: z.array(z.object({ name: z.string(), sourceId: IdSchema, type: z.string() })) });

/** Étapes du cursus de l'application élève : `progress` n'accepte de résultat que pour elles. */
export const CurriculumStepsSchema = z.object({ ids: z.array(z.string().regex(/^[a-z0-9-]{1,40}$/)).max(2000) });

export const SourcesCheckSchema = z.object({ ids: Ids });
export const SourcesCheckResultSchema = z.object({ unknown: z.array(z.string()) });

/** Suivi d'une feuille de route sans les positions des élèves (ajoutées par `classroom`). */
export const RoadmapTrackingBaseSchema = RoadmapTrackingSchema.omit({ className: true, positions: true });
export type RoadmapTrackingBase = z.infer<typeof RoadmapTrackingBaseSchema>;

/* ---------- classroom ---------- */

export const TeacherStatsResultSchema = z.object({ stats: z.record(z.string(), z.object({ classes: z.number().int(), students: z.number().int() })) });
export const TransferSchema = z.object({ to: IdSchema.nullable() });
export const ChatModeChangeSchema = z.object({ mode: z.enum(["reactions", "text"]) });

export const LivePlayerSchema = z.object({ id: IdSchema, firstName: z.string(), tone: z.string(), teamId: IdSchema.nullable(), skill: z.number().min(0).max(1) });
export type LivePlayer = z.infer<typeof LivePlayerSchema>;

export const LiveSetupSchema = z.object({
  teacherId: IdSchema,
  teacherName: z.string(),
  quiz: QuizSchema,
  players: z.array(LivePlayerSchema),
  teams: z.array(z.object({ id: IdSchema, name: z.string(), color: z.string(), captainId: IdSchema.nullable() })),
  presetsOnly: z.boolean(),
});
export type LiveSetup = z.infer<typeof LiveSetupSchema>;

export const LiveStatusSchema = z.object({ status: z.enum(["live", "done"]) });

export const GlobalCountsSchema = z.object({ classes: z.number().int(), students: z.number().int(), liveQuizzes: z.number().int() });

/* ---------- audit ---------- */

export const JournalEventSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,60}$/),
  at: TimestampSchema,
  author: z.string().max(120),
  tone: ToneSchema,
  action: z.string().max(200),
  target: z.string().max(300),
});
export type JournalEvent = z.infer<typeof JournalEventSchema>;

export const OkResultSchema = z.object({ ok: z.literal(true) });
