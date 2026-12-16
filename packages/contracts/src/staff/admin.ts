import { z } from "zod";
import { ContentStatusSchema, PreviewSpecSchema } from "./catalog";
import { IdSchema, IllustrationSchema, text, TimestampSchema, ToneSchema } from "./common";

/** Back-office administrateur (écrans 10.x à 12.x). */

/* ---------- Feuilles de route (10.1, 10.2, 10.5) ---------- */

export const ModuleSchema = z.enum(["solfege", "piano", "guitare", "clarinette", "violon", "flute"]);
export type ModuleKey = z.infer<typeof ModuleSchema>;

export const RoadmapSummarySchema = z.object({
  id: IdSchema,
  module: ModuleSchema,
  name: z.string().max(80),
  subtitle: z.string().max(80),
  steps: z.number().int(),
  version: z.number().int().nullable(),
  draftVersion: z.number().int().nullable(),
  status: ContentStatusSchema,
  activeStudents: z.number().int().nullable(),
  passScore: z.number().int(),
  quizLength: z.number().int(),
  guestAccess: z.boolean(),
  updatedBy: z.string(),
  updatedAt: TimestampSchema,
});
export type RoadmapSummary = z.infer<typeof RoadmapSummarySchema>;

export const StepStateSchema = z.enum(["published", "modified", "new"]);

export const RoadmapStepEditSchema = z.object({
  id: IdSchema,
  title: z.string().max(80),
  tone: ToneSchema,
  activities: z.number().int(),
  bankSize: z.number().int(),
  recommended: z.number().int(),
  state: StepStateSchema,
  activeHomework: z.number().int(),
  courseId: IdSchema,
  bankId: IdSchema,
});
export type RoadmapStepEdit = z.infer<typeof RoadmapStepEditSchema>;

export const ChangeSchema = z.object({ kind: z.enum(["modified", "new", "removed"]), label: z.string() });

export const RoadmapSchema = RoadmapSummarySchema.extend({
  stepsList: z.array(RoadmapStepEditSchema),
  changes: z.array(ChangeSchema),
  teachersUsing: z.number().int(),
  publishedAt: TimestampSchema.nullable(),
});
export type Roadmap = z.infer<typeof RoadmapSchema>;

export const RoadmapCreateSchema = z.object({
  module: ModuleSchema,
  name: text(80, 3),
  source: z.enum(["blank", "template", "duplicate", "import"]),
  duplicateOf: IdSchema.nullable(),
  json: z.string().max(200_000).nullable(),
});

export const RoadmapUpdateSchema = z.object({
  roadmapId: IdSchema,
  passScore: z.number().int().min(5).max(10).optional(),
  quizLength: z.number().int().min(5).max(20).optional(),
  guestAccess: z.boolean().optional(),
  order: z.array(IdSchema).max(100).optional(),
  step: z.object({ id: IdSchema, title: text(80, 2).optional(), tone: ToneSchema.optional() }).optional(),
  addStep: text(80, 2).optional(),
  removeStep: IdSchema.optional(),
});

export const PublishRequestSchema = z.object({
  roadmapId: IdSchema,
  note: text(300),
  notifyTeachers: z.boolean(),
  scheduleAt: TimestampSchema.nullable(),
});

/* ---------- Cours (10.3) ---------- */

export const ActivityKindSchema = z.enum(["listen", "theory", "example", "song", "video"]);
export type ActivityKind = z.infer<typeof ActivityKindSchema>;

/**
 * Texte enrichi stocké en blocs structurés (jamais en HTML) : le rendu se
 * fait par React, donc sans risque d'injection.
 */
export const RichBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), text: z.string().max(120) }),
  z.object({ type: z.literal("paragraph"), text: z.string().max(2000) }),
  z.object({ type: z.literal("score"), abc: z.string().max(500), tempo: z.number().int().min(40).max(200) }),
  z.object({ type: z.literal("voice"), label: z.string().max(120), file: z.string().max(80), seconds: z.number().int() }),
]);
export type RichBlock = z.infer<typeof RichBlockSchema>;

export const ActivitySchema = z.object({
  id: IdSchema,
  kind: ActivityKindSchema,
  title: z.string().max(60),
  subtitle: z.string().max(80),
  blocks: z.array(RichBlockSchema).max(30),
});
export type Activity = z.infer<typeof ActivitySchema>;

export const CourseSchema = z.object({
  id: IdSchema,
  roadmapId: IdSchema,
  roadmapName: z.string(),
  step: z.number().int(),
  title: z.string().max(80),
  activities: z.array(ActivitySchema).max(12),
  savedAt: TimestampSchema,
});
export type Course = z.infer<typeof CourseSchema>;

export const CourseUpdateSchema = z.object({
  courseId: IdSchema,
  activities: z.array(ActivitySchema).max(12),
});

export const CourseSummarySchema = z.object({
  id: IdSchema,
  roadmapId: IdSchema,
  roadmapName: z.string(),
  step: z.number().int(),
  title: z.string(),
  activities: z.number().int(),
  state: StepStateSchema,
});

export const WorkshopSchema = z.object({
  id: IdSchema,
  theme: z.string(),
  name: z.string(),
  plays: z.number().int(),
  visible: z.boolean(),
  free: z.boolean(),
});

/* ---------- Banque de questions (10.4) ---------- */

export const QuestionTypeSchema = z.enum(["mcq-image", "mcq-audio", "mcq-text", "truefalse", "clapback", "order"]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const QuestionSchema = z.object({
  id: IdSchema,
  type: QuestionTypeSchema,
  prompt: z.string().max(140),
  choices: z.array(z.object({ label: z.string().max(40), figure: z.enum(["n-q", "n-h", "n-w", "n-8"]).nullable() })).max(6),
  correct: z.number().int().min(0).max(5),
  explanation: z.string().max(300),
  topic: z.string().max(40),
  difficulty: z.number().int().min(1).max(3),
  successRate: z.number().nullable(),
  status: ContentStatusSchema,
  insight: z.string().max(200).nullable(),
});
export type Question = z.infer<typeof QuestionSchema>;

export const QuestionBankSchema = z.object({
  id: IdSchema,
  roadmapName: z.string(),
  step: z.number().int(),
  stepTitle: z.string(),
  passScore: z.number().int(),
  quizLength: z.number().int(),
  minimum: z.number().int(),
  questions: z.array(QuestionSchema),
});
export type QuestionBank = z.infer<typeof QuestionBankSchema>;

export const QuestionSaveSchema = z.object({
  bankId: IdSchema,
  question: QuestionSchema.omit({ successRate: true, status: true, insight: true }).extend({
    id: IdSchema.nullable(),
    prompt: text(140, 3),
    explanation: text(300),
  }),
});

/* ---------- Catalogue côté administrateur (11.1 à 11.3) ---------- */

export const AdminCategorySchema = z.object({
  id: IdSchema,
  name: z.string().max(80),
  type: z.string().regex(/^[a-z_]{3,40}$/),
  levels: z.string().max(30),
  exercises: z.number().int(),
  workshops: z.boolean(),
  free: z.boolean(),
  status: ContentStatusSchema,
  description: z.string().max(300),
  ages: z.tuple([z.number().int(), z.number().int()]),
  order: z.number().int(),
  tone: ToneSchema,
  teachersUsing: z.number().int(),
  assignments: z.number().int(),
  exerciseIds: z.array(IdSchema),
});
export type AdminCategory = z.infer<typeof AdminCategorySchema>;

export const AdminThemeSchema = z.object({
  id: IdSchema,
  name: z.string().max(60),
  categories: z.array(AdminCategorySchema),
});
export type AdminTheme = z.infer<typeof AdminThemeSchema>;

export const CategorySaveSchema = z.object({
  themeId: IdSchema,
  id: IdSchema.nullable(),
  name: text(80, 3),
  description: text(300),
  ages: z.tuple([z.number().int().min(3).max(18), z.number().int().min(3).max(18)]),
  order: z.number().int().min(1).max(50),
  tone: ToneSchema,
  workshops: z.boolean(),
  free: z.boolean(),
  themeOrder: z.array(IdSchema).max(50).optional(),
});

export const NamingParamsSchema = z.object({
  mode: z.literal("parametric"),
  clef: z.enum(["treble", "bass", "mixed"]),
  low: z.string().regex(/^[A-G][1-7]$/),
  high: z.string().regex(/^[A-G][1-7]$/),
  notesPerStaff: z.number().int().min(3).max(8),
  value: z.enum(["quarter", "whole"]),
  questions: z.number().int().min(4).max(20),
  naming: z.enum(["student", "latin", "letters"]),
  generation: z.enum(["auto", "manual"]),
  listen: z.boolean(),
  hint: z.boolean(),
  adaptive: z.boolean(),
});
export type NamingParams = z.infer<typeof NamingParamsSchema>;

export const DictationParamsSchema = z.object({
  mode: z.literal("manual"),
  melody: z.array(z.object({ note: z.string().regex(/^[A-G][1-7]$/), beats: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(0.5)]) })).min(2).max(24),
  key: z.string().max(20),
  tempo: z.number().int().min(40).max(160),
  rhythm: z.string().max(40),
  listens: z.number().int().min(1).max(6),
  instrument: z.string().max(20),
  pitchWeight: z.number().int().min(0).max(100),
  firstGiven: z.boolean(),
  tonicChord: z.boolean(),
  countIn: z.boolean(),
});
export type DictationParams = z.infer<typeof DictationParamsSchema>;

export const ExerciseParamsSchema = z.discriminatedUnion("mode", [NamingParamsSchema, DictationParamsSchema]);
export type ExerciseParams = z.infer<typeof ExerciseParamsSchema>;

export const AdminExerciseSchema = z.object({
  id: IdSchema,
  categoryId: IdSchema,
  categoryName: z.string(),
  themeName: z.string(),
  title: z.string().max(80),
  type: z.string(),
  level: z.number().int(),
  levelLabel: z.string(),
  version: z.number().int().nullable(),
  draftVersion: z.number().int().nullable(),
  status: ContentStatusSchema,
  /** `null` : type d'exercice sans éditeur dédié (édition en JSON). */
  params: ExerciseParamsSchema.nullable(),
  preview: PreviewSpecSchema,
  versions: z.array(z.object({ version: z.number().int(), at: TimestampSchema, by: z.string(), note: z.string() })),
  usage: z.array(z.object({ label: z.string(), count: z.number().int() })),
});
export type AdminExercise = z.infer<typeof AdminExerciseSchema>;

export const ExerciseSaveSchema = z.object({
  exerciseId: IdSchema,
  title: text(80, 3),
  params: ExerciseParamsSchema,
  publish: z.boolean(),
});

/* ---------- Recueils et canons (11.4, 11.5) ---------- */

export const CollectionEntrySchema = z.object({
  id: IdSchema,
  reference: z.string().max(80),
  unit: z.string().max(20),
  meter: z.string().max(8),
  hands: z.enum(["one", "two"]),
  enteredBy: z.string().nullable(),
  enteredAt: TimestampSchema.nullable(),
  verification: z.enum(["todo", "pending", "verified"]),
  verifiedBy: z.string().nullable(),
  published: z.boolean(),
  lineId: z.string().max(20).nullable(),
});
export type CollectionEntry = z.infer<typeof CollectionEntrySchema>;

export const CollectionSchema = z.object({
  id: IdSchema,
  name: z.string(),
  total: z.number().int(),
  entered: z.number().int(),
  verified: z.number().int(),
  pending: z.number().int(),
  published: z.number().int(),
  entries: z.array(CollectionEntrySchema),
});
export type Collection = z.infer<typeof CollectionSchema>;

export const CollectionVerifySchema = z.object({
  collectionId: IdSchema,
  entryId: IdSchema,
  action: z.enum(["verify", "publish"]),
});

/**
 * Une mesure : suite de figures. `q` noire, `h` blanche, `w` ronde,
 * `8` deux croches, `3` triolet de croches, `r` soupir (tous en temps).
 */
export const FigureSchema = z.enum(["q", "h", "w", "8", "3", "r"]);
export type Figure = z.infer<typeof FigureSchema>;
export const FIGURE_BEATS: Record<Figure, number> = { q: 1, h: 2, w: 4, "8": 1, "3": 1, r: 1 };
export const MeasureSchema = z.array(FigureSchema).max(8);

export const CanonSchema = z.object({
  id: IdSchema,
  title: z.string(),
  source: z.string(),
  tempo: z.number().int(),
  meter: z.string(),
  key: z.string(),
  metronome: z.boolean(),
  measures: z.array(MeasureSchema).min(1).max(32),
  fermatas: z.array(z.number().int()),
  voices: z.array(z.object({ name: z.string(), entry: z.number().int() })).min(1).max(4),
  studentVoice: z.number().int(),
  playedVoices: z.array(z.number().int()),
  timbre: z.string(),
  repeats: z.number().int().min(1).max(4),
  enteredBy: z.string(),
  enteredById: IdSchema,
  enteredAt: TimestampSchema,
  verification: z.enum(["pending", "requested", "verified"]),
  reviewer: z.string().nullable(),
});
export type Canon = z.infer<typeof CanonSchema>;

export const CanonSaveSchema = z.object({
  canonId: IdSchema,
  tempo: z.number().int().min(40).max(200).optional(),
  meter: z.enum(["2/4", "3/4", "4/4"]).optional(),
  key: z.string().max(20).optional(),
  metronome: z.boolean().optional(),
  measures: z.array(MeasureSchema).min(1).max(32).optional(),
  fermatas: z.array(z.number().int().min(1).max(32)).max(32).optional(),
  studentVoice: z.number().int().min(1).max(4).optional(),
  timbre: z.string().max(20).optional(),
  repeats: z.number().int().min(1).max(4).optional(),
  requestReviewFrom: z.string().max(80).optional(),
  verify: z.boolean().optional(),
});

/* ---------- Comptes et ressources (12.x) ---------- */

export const TeacherAccountSchema = z.object({
  id: IdSchema,
  name: z.string(),
  email: z.email(),
  school: z.string(),
  tone: ToneSchema,
  classes: z.number().int(),
  students: z.number().int(),
  twoFactor: z.boolean(),
  lastLogin: TimestampSchema.nullable(),
  status: z.enum(["active", "invited", "suspended", "deleted"]),
});
export type TeacherAccount = z.infer<typeof TeacherAccountSchema>;

export const TeacherInviteSchema = z.object({
  name: text(80, 3),
  email: z.email().max(254),
  school: text(120, 2),
});

export const TeacherPatchSchema = z.object({
  teacherId: IdSchema,
  action: z.enum(["suspend", "reactivate", "resend", "delete", "reset2fa"]),
  transferTo: IdSchema.nullable().optional(),
});

export const SampleBankSchema = z.object({
  register: z.string(),
  range: z.string(),
  dynamics: z.string(),
  sizeMb: z.number(),
  offline: z.boolean(),
  status: z.enum(["published", "processing"]),
});

export const InstrumentSchema = z.object({
  id: IdSchema,
  name: z.string(),
  subtitle: z.string(),
  illustration: z.union([IllustrationSchema, z.literal("mascot")]),
  tone: ToneSchema,
  transposition: z.string(),
  transposedDisplay: z.boolean(),
  range: z.string(),
  fingerings: z.string().nullable(),
  banks: z.array(SampleBankSchema),
  usage: z.string(),
});
export type Instrument = z.infer<typeof InstrumentSchema>;

export const InstrumentPatchSchema = z.object({
  instrumentId: IdSchema,
  transposedDisplay: z.boolean().optional(),
  offline: z.object({ register: z.string().max(40), value: z.boolean() }).optional(),
  upload: z.object({ register: text(40, 2), range: text(40, 2), sizeMb: z.number().positive().max(200) }).optional(),
});

export const ReportSchema = z.object({
  id: IdSchema,
  kind: z.enum(["filtered", "nickname", "recording"]),
  title: z.string(),
  context: z.string(),
  at: TimestampSchema,
  status: z.enum(["open", "closed"]),
  room: z.object({ name: z.string(), context: z.string() }).nullable(),
  messages: z.array(
    z.object({ author: z.string(), tone: ToneSchema, text: z.string(), flag: z.enum(["none", "masked", "preset"]) }),
  ),
  roomMode: z.enum(["text", "reactions", "closed"]),
});
export type Report = z.infer<typeof ReportSchema>;

export const ReportResolveSchema = z.object({
  reportId: IdSchema,
  action: z.enum(["close", "warn-teacher", "reactions-only", "close-room"]),
});

export const GlobalStatsSchema = z.object({
  activeStudents: z.number().int(),
  guestStudents: z.number().int(),
  teachers: z.number().int(),
  classes: z.number().int(),
  exercisesPlayed: z.number().int(),
  exercisesTrend: z.number(),
  liveQuizzes: z.number().int(),
  medianTimerSpreadMs: z.number().int(),
  daily: z.array(z.object({ day: TimestampSchema, students: z.number().int() })),
  topWorkshops: z.array(z.object({ name: z.string(), theme: z.string(), share: z.number() })),
});
export type GlobalStats = z.infer<typeof GlobalStatsSchema>;

export const JournalEntrySchema = z.object({
  id: IdSchema,
  at: TimestampSchema,
  author: z.string(),
  tone: ToneSchema,
  action: z.string(),
  target: z.string(),
});
export type JournalEntry = z.infer<typeof JournalEntrySchema>;

export const JournalQuerySchema = z.object({ limit: z.number().int().min(1).max(500).optional() });
