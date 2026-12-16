import type {
  AdminExercise,
  Canon,
  Collection,
  Course,
  GlobalStats,
  Instrument as InstrumentAsset,
  JournalEntry,
  QuestionBank,
  Report,
  Roadmap,
  TeacherAccount,
} from "@musikids/contracts/staff/admin";
import type { ContentStatus, PreviewSpec } from "@musikids/contracts/staff/catalog";
import type { Announcement, ChatLog, Group, Team } from "@musikids/contracts/staff/classes";
import type { ClassColor, IllustrationKey, Instrument, Level, Severity, Tone } from "@musikids/contracts/staff/common";
import type { Correction, CorrectionPublish, Homework } from "@musikids/contracts/staff/homework";
import type { Quiz } from "@musikids/contracts/staff/quiz";
import type { SECRET_IMAGES } from "@musikids/contracts/staff/classes";

/**
 * État métier des données de démonstration. Le serveur simulé du
 * navigateur le conserve en un seul document JSON ; les microservices le
 * répartissent entre leurs bases. Les lignes portent les champs « serveur »
 * (propriétaire, lien avec les élèves…) dont on dérive les réponses.
 */
export type SecretImage = (typeof SECRET_IMAGES)[number];

export interface StudentRow {
  id: string;
  code: string;
  firstName: string;
  age: number;
  tone: Tone;
  instrument: Instrument;
  level: Level;
  step: number;
  lastActivityAt: number;
  homeworkDone: number;
  homeworkTotal: number;
  device: string | null;
  registeredAt: number;
  parentValidated: boolean;
  secretImages: SecretImage[];
  /** Scores sur les axes `SKILL_AXES`, de 0 à 100. */
  skills: number[];
  weekMinutes: number;
  weekDays: number;
}

export interface ClassRow {
  id: string;
  teacherId: string;
  name: string;
  color: ClassColor;
  illustration: IllustrationKey;
  schedule: string;
  year: string;
  level: Level;
  instrument: Instrument;
  coTeacher: string | null;
  ranking: boolean;
  chatMode: "reactions" | "text";
  roadmapId: string;
  studentIds: string[];
  teams: Team[];
  groups: Group[];
  announcements: Announcement[];
  submissionRate: number;
  averageScore: number;
  weakTopic: { label: string; severity: Severity } | null;
  topics: { label: string; score: number }[];
}

export interface HomeworkRow extends Homework {
  teacherId: string;
  audienceIds: string[];
}

export interface CorrectionRow extends Correction {
  teacherId: string;
  review: CorrectionPublish | null;
}

export interface ResultsRow {
  homeworkId: string;
  levelId: string;
  avgMinutes: number;
  insight: string;
  worstNote: string;
  /** Points par question (0 à 4 notes justes) ; `null` = non rendu. */
  rows: { studentId: string; points: (number | null)[]; overrides: Record<string, { score: number; reason: string }> }[];
}

export interface QuizRow extends Quiz {
  teacherId: string;
}

export interface ThemeRow {
  id: string;
  name: string;
  order: number;
}

export interface CategoryRow {
  id: string;
  themeId: string;
  name: string;
  summary: string;
  description: string;
  tone: Tone;
  levelsLabel: string;
  ages: [number, number];
  answerType: string;
  minutes: number;
  instruments: string[];
  keyboard: string;
  version: number;
  status: ContentStatus;
  type: string;
  workshops: boolean;
  free: boolean;
  order: number;
  teachersUsing: number;
  assignments: number;
}

export interface ExerciseRow extends Omit<AdminExercise, "categoryName" | "themeName" | "usage"> {
  detail: string;
  questions: number;
  preview: PreviewSpec;
  usage: string[];
}

export interface MockState {
  classes: ClassRow[];
  students: StudentRow[];
  homework: HomeworkRow[];
  corrections: CorrectionRow[];
  results: ResultsRow[];
  quizzes: QuizRow[];
  chatLogs: Record<string, ChatLog>;
  themes: ThemeRow[];
  categories: CategoryRow[];
  exercises: ExerciseRow[];
  /** Favoris par enseignant. */
  favorites: Record<string, string[]>;
  /** Dernière affectation d'une catégorie, par enseignant : `teacherId:categoryId`. */
  lastGiven: Record<string, string>;
  roadmaps: Roadmap[];
  courses: Course[];
  banks: QuestionBank[];
  collections: Collection[];
  canons: Canon[];
  teachers: TeacherAccount[];
  instruments: InstrumentAsset[];
  reports: Report[];
  journal: JournalEntry[];
  stats: GlobalStats;
}
