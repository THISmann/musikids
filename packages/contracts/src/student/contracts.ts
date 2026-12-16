import { z } from "zod";

/**
 * Contrats de l'API élève. Chaque réponse est validée avec ces schémas
 * avant d'atteindre l'interface : une donnée inattendue (API compromise,
 * version incompatible) est rejetée au lieu d'être affichée.
 */

// ---------- Valeurs de base ----------

export const STUDENT_CODE_PATTERN = /^[A-Z]{3}-\d{4}$/;
export const StudentCodeSchema = z.string().regex(STUDENT_CODE_PATTERN, "Code élève invalide");

export const SECRET_IMAGES = ["sun", "moon", "heart", "leaf", "fish", "cloud", "music", "star", "gift"] as const;
export const SecretImageSchema = z.enum(SECRET_IMAGES);
export type SecretImage = z.infer<typeof SecretImageSchema>;
export const SECRET_LENGTH = 3;

export const AVATARS = ["leaf", "fish", "heart", "sun", "moon", "music", "star", "cloud"] as const;
export const AvatarSchema = z.enum(AVATARS);
export type Avatar = z.infer<typeof AvatarSchema>;

export const INSTRUMENTS = ["violin", "piano", "guitar", "clarinet", "recorder", "percussion", "none"] as const;
export const InstrumentSchema = z.enum(INSTRUMENTS);
export type Instrument = z.infer<typeof InstrumentSchema>;

export const LevelSchema = z.enum(["eveil", "initiation", "cycle1", "unknown"]);
export type Level = z.infer<typeof LevelSchema>;

export const INTERESTS = [
  "Chansons", "Comptines", "Rythme", "Piano", "Jeux d'écoute", "Chant",
  "Classique", "Musiques de films", "Percussions", "Danse", "Musiques du monde", "Lire les notes",
] as const;

export const NamingSchema = z.enum(["latin", "letters"]);

/** Prénom seul : lettres, espaces, tiret, apostrophe. Pas de nom de famille. */
export const FirstNameSchema = z
  .string()
  .trim()
  .min(1, "Écris ton prénom")
  .max(20, "Ton prénom est trop long")
  .regex(/^[\p{L}][\p{L}' -]*$/u, "Seulement des lettres");

// ---------- Profil et session ----------

export const ProfileSchema = z.object({
  id: z.string().min(1),
  code: StudentCodeSchema,
  firstName: FirstNameSchema,
  avatar: AvatarSchema,
  age: z.number().int().min(5).max(18),
  instrument: InstrumentSchema,
  level: LevelSchema,
  interests: z.array(z.string().max(40)).max(20),
  naming: NamingSchema,
  accountStatus: z.enum(["pending_parent", "active"]),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const SessionSchema = z.object({
  accessToken: z.string().min(16),
  expiresAt: z.number().int(),
  profile: ProfileSchema,
});
export type Session = z.infer<typeof SessionSchema>;

export const LookupSchema = z.object({ firstName: FirstNameSchema });

export const LoginRequestSchema = z.object({
  code: StudentCodeSchema,
  images: z.array(SecretImageSchema).length(SECRET_LENGTH),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const SignupRequestSchema = z.object({
  firstName: FirstNameSchema,
  avatar: AvatarSchema,
  age: z.number().int().min(5).max(18),
  instrument: InstrumentSchema,
  level: LevelSchema,
  interests: z.array(z.enum(INTERESTS)).max(INTERESTS.length),
  naming: NamingSchema,
  images: z
    .array(SecretImageSchema)
    .length(SECRET_LENGTH)
    .refine((imgs) => new Set(imgs).size === SECRET_LENGTH, "Trois images différentes"),
  parentEmail: z.email("Adresse e-mail invalide").max(254),
  parentConsent: z.literal(true, "Le parent doit accepter les conditions"),
});
export type SignupRequest = z.infer<typeof SignupRequestSchema>;

export const SettingsPatchSchema = ProfileSchema.pick({ avatar: true, naming: true, instrument: true }).partial();
export type SettingsPatch = z.infer<typeof SettingsPatchSchema>;

// ---------- Contenus (cours) ----------

const RhythmSymbolSchema = z.enum(["n-q", "n-h", "n-w", "n-8"]);
const ClefSchema = z.enum(["treble", "bass"]);
const NoteTextSchema = z.string().regex(/^[A-G]\d$/);

export const FigureSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("rhythm"), symbol: RhythmSymbolSchema }),
  z.object({ kind: z.literal("staff"), clef: ClefSchema, note: NoteTextSchema }),
]);

export const QuizQuestionSchema = z.object({
  id: z.string(),
  prompt: z.string().max(200),
  figure: FigureSchema.optional(),
  choices: z
    .array(z.object({ id: z.string(), label: z.string().max(60).optional(), figure: FigureSchema.optional() }))
    .min(2)
    .max(6),
  answerId: z.string(),
  topic: z.string().max(80),
});

/** Texte enrichi sans HTML : des segments, éventuellement en gras. */
export const RichTextSchema = z.array(z.object({ text: z.string().max(600), strong: z.boolean().optional() }));
export type RichText = z.infer<typeof RichTextSchema>;

export const LessonBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), content: RichTextSchema }),
  z.object({ type: z.literal("tip"), content: RichTextSchema }),
  z.object({
    type: z.literal("figures"),
    items: z.array(z.object({ symbol: RhythmSymbolSchema, label: z.string(), beats: z.number().positive() })).max(6),
    highlight: z.number().int().optional(),
  }),
  z.object({ type: z.literal("staff"), clef: ClefSchema, notes: z.array(NoteTextSchema).max(12), labels: z.boolean() }),
  z.object({
    type: z.literal("listen"),
    label: z.string().max(60),
    /** Durées en temps à jouer au métronome, ou notes à jouer. */
    beats: z.array(z.number().positive()).max(32).optional(),
    notes: z.array(NoteTextSchema).max(16).optional(),
  }),
]);
export type LessonBlock = z.infer<typeof LessonBlockSchema>;

export const StepSchema = z.object({
  id: z.string(),
  number: z.number().int().positive(),
  title: z.string().max(80),
  subtitle: z.string().max(80),
  free: z.boolean(),
  lesson: z.array(LessonBlockSchema).max(20),
  bank: z.object({
    questions: z.array(QuizQuestionSchema),
    generators: z.array(
      z.object({ kind: z.literal("staff-naming"), clef: ClefSchema, low: NoteTextSchema, high: NoteTextSchema }),
    ),
  }),
});
export type Step = z.infer<typeof StepSchema>;

export const ArchColorSchema = z.enum(["mint", "peach", "pink", "sand", "lilac", "grey"]);
export type ArchColor = z.infer<typeof ArchColorSchema>;

export const IllustrationSchema = z.enum([
  "ill-staff", "ill-piano", "ill-guitar", "ill-clarinet", "ill-violin", "ill-recorder", "ill-conga",
]);
export type Illustration = z.infer<typeof IllustrationSchema>;

export const CourseModuleSchema = z.object({
  id: z.string(),
  name: z.string().max(40),
  level: z.string().max(40),
  color: ArchColorSchema,
  illustration: IllustrationSchema,
  totalSteps: z.number().int().positive(),
  steps: z.array(StepSchema),
});
export type CourseModule = z.infer<typeof CourseModuleSchema>;

export const CurriculumSchema = z.object({ modules: z.array(CourseModuleSchema) });
export type Curriculum = z.infer<typeof CurriculumSchema>;

export const StepProgressSchema = z.object({
  stepId: z.string(),
  bestScore: z.number().int().min(0).max(10),
  passed: z.boolean(),
});
export type StepProgress = z.infer<typeof StepProgressSchema>;

// ---------- Ateliers ----------

export const ExerciseRefSchema = z.object({
  id: z.string(),
  name: z.string().max(60),
  description: z.string().max(80),
  /** Chemin interne de l'exercice, vérifié avant navigation. */
  path: z.string().regex(/^\/exercice\/[a-z0-9/-]+(\?[a-z0-9=&-]+)?$/),
  free: z.boolean(),
  icon: z.enum(["music", "users", "headphones", "book", "mic", "star"]),
  color: ArchColorSchema,
});
export type ExerciseRef = z.infer<typeof ExerciseRefSchema>;

export const WorkshopThemeSchema = z.object({
  id: z.string(),
  name: z.string().max(40),
  category: z.enum(["ear", "rhythm", "reading"]),
  summary: z.string().max(60),
  color: ArchColorSchema,
  illustration: z.union([IllustrationSchema, z.literal("i-headphones"), z.literal("dictation")]),
  exercises: z.array(ExerciseRefSchema),
});
export type WorkshopTheme = z.infer<typeof WorkshopThemeSchema>;
export const WorkshopsSchema = z.array(WorkshopThemeSchema);

// ---------- Classes et devoirs ----------

export const ClassItemSchema = z.object({
  id: z.string(),
  kind: z.enum(["live", "homework", "recording", "team", "series"]),
  title: z.string().max(80),
  subtitle: z.string().max(80),
  dueAt: z.number().int().nullable(),
  status: z.enum(["upcoming", "todo", "submitted", "graded"]),
  grade: z.string().max(20).nullable(),
  /** Exercice à lancer pour un devoir interactif. */
  path: ExerciseRefSchema.shape.path.nullable(),
  feedback: z.object({ text: z.string().max(300), stars: z.number().int().min(0).max(3) }).nullable(),
});
export type ClassItem = z.infer<typeof ClassItemSchema>;

export const ClassroomSchema = z.object({
  id: z.string(),
  name: z.string().max(60),
  teacher: z.string().max(60),
  studentCount: z.number().int().nonnegative(),
  schedule: z.string().max(40),
  color: ArchColorSchema,
  message: z.string().max(300).nullable(),
  items: z.array(ClassItemSchema),
});
export type Classroom = z.infer<typeof ClassroomSchema>;
export const ClassroomsSchema = z.array(ClassroomSchema);

export const NotificationSchema = z.object({
  id: z.string(),
  text: z.string().max(120),
  detail: z.string().max(120),
  at: z.number().int(),
});
export type AppNotification = z.infer<typeof NotificationSchema>;
export const NotificationsSchema = z.array(NotificationSchema);

export const SubmissionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("score"),
    homeworkId: z.string(),
    score: z.number().min(0).max(1),
    detail: z.record(z.string(), z.number()).optional(),
  }),
  z.object({ kind: z.literal("recording"), homeworkId: z.string(), durationMs: z.number().int().positive() }),
]);
export type Submission = z.infer<typeof SubmissionSchema>;

// ---------- Quiz en direct ----------

export const LiveQuestionSchema = z.object({
  id: z.string(),
  index: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  prompt: z.string().max(200),
  figure: FigureSchema.optional(),
  /** Sons à faire écouter (numéros MIDI ; un groupe = sons simultanés). */
  sequence: z.array(z.array(z.number().int().min(21).max(108)).max(4)).max(8).optional(),
  choices: z.array(z.object({ id: z.string(), label: z.string().max(60) })).min(2).max(4),
  startsAt: z.number(),
  endsAt: z.number(),
});
export type LiveQuestion = z.infer<typeof LiveQuestionSchema>;

export const LiveEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("lobby"),
    title: z.string(),
    teacher: z.string(),
    className: z.string(),
    questionCount: z.number().int(),
    players: z.array(z.object({ initial: z.string().max(2), color: ArchColorSchema, me: z.boolean() })),
    mode: z.enum(["solo", "team"]),
  }),
  z.object({ type: z.literal("question_start"), question: LiveQuestionSchema }),
  z.object({ type: z.literal("answers_count"), questionId: z.string(), answered: z.number().int(), total: z.number().int() }),
  z.object({
    type: z.literal("team_state"),
    questionId: z.string(),
    team: z.string(),
    captain: z.boolean(),
    proposals: z.array(z.object({ choiceId: z.string(), voters: z.array(z.string().max(2)) })),
    reactions: z.array(z.object({ from: z.string().max(2), text: z.string().max(40) })),
    locked: z.boolean(),
  }),
  z.object({
    type: z.literal("question_end"),
    questionId: z.string(),
    correctId: z.string(),
    myChoiceId: z.string().nullable(),
    explanation: z.string().max(200),
  }),
  z.object({
    type: z.literal("quiz_end"),
    rank: z.number().int().positive(),
    score: z.number().int().nonnegative(),
    total: z.number().int().positive(),
  }),
]);
export type LiveEvent = z.infer<typeof LiveEventSchema>;
