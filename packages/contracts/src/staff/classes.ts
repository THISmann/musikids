import { z } from "zod";
import {
  ClassColorSchema,
  IdSchema,
  IllustrationSchema,
  InstrumentSchema,
  LevelSchema,
  SeveritySchema,
  StudentCodeSchema,
  text,
  TimestampSchema,
  ToneSchema,
} from "./common";

/** Espace enseignant : classes, élèves, équipes, groupes, annonces (écrans 7.x). */

/** Effectif maximal d'une classe ; borne aussi les listes d'élèves reçues (équipes, groupes). */
export const MAX_CLASS_SIZE = 40;

export const ChatModeSchema = z.enum(["reactions", "text"]);

export const ClassSummarySchema = z.object({
  id: IdSchema,
  name: z.string().max(60),
  color: ClassColorSchema,
  illustration: IllustrationSchema,
  schedule: z.string().max(60),
  year: z.string().regex(/^\d{4}-\d{4}$/),
  level: LevelSchema,
  instrument: InstrumentSchema,
  studentCount: z.number().int().nonnegative(),
  coTeacher: z.string().max(80).nullable(),
  ranking: z.boolean(),
  chatMode: ChatModeSchema,
  activeHomework: z.number().int().nonnegative(),
  nextQuiz: z.string().max(40).nullable(),
  submissionRate: z.number().min(0).max(100),
  averageScore: z.number().min(0).max(100),
  weakTopic: z.object({ label: z.string(), severity: SeveritySchema }).nullable(),
  roadmapId: IdSchema,
});
export type ClassSummary = z.infer<typeof ClassSummarySchema>;

export const StudentSchema = z.object({
  id: IdSchema,
  code: StudentCodeSchema,
  firstName: z.string().max(40),
  age: z.number().int().min(4).max(18),
  tone: ToneSchema,
  instrument: InstrumentSchema,
  level: LevelSchema,
  roadmap: z.object({ name: z.string(), step: z.number().int(), total: z.number().int() }),
  lastActivityDays: z.number().int().nonnegative(),
  homeworkDone: z.number().int().nonnegative(),
  homeworkTotal: z.number().int().nonnegative(),
  device: z.string().max(40).nullable(),
  registeredAt: TimestampSchema,
});
export type Student = z.infer<typeof StudentSchema>;

export const TeamSchema = z.object({
  id: IdSchema,
  name: z.string().max(40),
  color: ClassColorSchema,
  memberIds: z.array(IdSchema),
  captainId: IdSchema.nullable(),
});
export type Team = z.infer<typeof TeamSchema>;

export const GroupSchema = z.object({
  id: IdSchema,
  name: z.string().max(60),
  memberIds: z.array(IdSchema),
  severity: SeveritySchema,
  origin: z.string().max(80).nullable(),
});
export type Group = z.infer<typeof GroupSchema>;

export const AnnouncementSchema = z.object({
  id: IdSchema,
  text: z.string().max(500),
  emailParents: z.boolean(),
  createdAt: TimestampSchema,
});
export type Announcement = z.infer<typeof AnnouncementSchema>;

export const ClassDetailSchema = ClassSummarySchema.extend({
  students: z.array(StudentSchema),
  teams: z.array(TeamSchema),
  groups: z.array(GroupSchema),
  announcements: z.array(AnnouncementSchema),
});
export type ClassDetail = z.infer<typeof ClassDetailSchema>;

export const DashboardSchema = z.object({
  today: TimestampSchema,
  kpis: z.object({
    pendingCorrections: z.number().int(),
    audioCorrections: z.number().int(),
    dueThisWeek: z.number().int(),
    nextDueLabel: z.string().nullable(),
    inactiveCount: z.number().int(),
    inactiveNames: z.array(z.string()),
    nextQuiz: z.object({ label: z.string(), title: z.string(), className: z.string(), quizId: IdSchema }).nullable(),
  }),
  classes: z.array(ClassSummarySchema),
  todo: z.array(
    z.object({ correctionId: IdSchema, firstName: z.string(), tone: ToneSchema, label: z.string() }),
  ),
  topics: z.object({ className: z.string(), items: z.array(z.object({ label: z.string(), score: z.number() })) }),
  inactive: z.array(
    z.object({ studentId: IdSchema, firstName: z.string(), tone: ToneSchema, className: z.string(), days: z.number().int() }),
  ),
});
export type Dashboard = z.infer<typeof DashboardSchema>;

export const ClassCreateSchema = z.object({
  name: text(60, 2),
  year: z.string().regex(/^\d{4}-\d{4}$/),
  level: LevelSchema,
  instrument: InstrumentSchema,
  color: ClassColorSchema,
  illustration: IllustrationSchema,
  schedule: text(60, 2),
  coTeacherEmail: z.union([z.literal(""), z.email().max(254)]),
});
export type ClassCreate = z.infer<typeof ClassCreateSchema>;

export const ClassPatchSchema = z.object({
  classId: IdSchema,
  ranking: z.boolean().optional(),
  chatMode: ChatModeSchema.optional(),
  name: text(60, 2).optional(),
  schedule: text(60, 2).optional(),
});

export const StudentLookupSchema = z.object({
  firstName: z.string(),
  age: z.number().int(),
  tone: ToneSchema,
  instrument: InstrumentSchema,
  level: LevelSchema,
  registeredAt: TimestampSchema,
  parentValidated: z.boolean(),
  alreadyInClass: z.boolean(),
  otherClasses: z.number().int().nonnegative(),
});
export type StudentLookup = z.infer<typeof StudentLookupSchema>;

/** Images secrètes de connexion de l'élève (identifiants du sprite). */
export const SECRET_IMAGES = ["sun", "moon", "star", "heart", "cloud", "fish", "leaf", "music", "gift", "flame", "crown", "bell"] as const;
export const SecretImagesSchema = z.object({ images: z.array(z.enum(SECRET_IMAGES)).length(3) });

export const ChatLogSchema = z.array(
  z.object({ at: TimestampSchema, team: z.string(), author: z.string(), text: z.string(), filtered: z.boolean() }),
);
export type ChatLog = z.infer<typeof ChatLogSchema>;
