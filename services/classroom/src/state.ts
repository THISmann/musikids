import type { ChatLog } from "@musikids/contracts/staff/classes";
import type { ClassRow, CorrectionRow, HomeworkRow, QuizRow, ResultsRow } from "@musikids/demo-data/staff/state";
import { ATTEMPTS_SQL } from "@musikids/service-kit/attempts";
import { DocTable, docTableSql, type Migration } from "@musikids/service-kit/db";
import { OUTBOX_SQL } from "@musikids/service-kit/outbox";
import type { UnitOfWork } from "@musikids/service-kit/uow";

/** Essais accordés quand le devoir n'en précise pas (données de démonstration) : le maximum proposé à l'enseignant. */
export const DEFAULT_ATTEMPTS = 3;

/** Devoir : la ligne du simulateur plus le chemin de l'exercice à lancer dans la PWA. */
export interface HomeworkDoc extends HomeworkRow {
  studentPath?: string | null;
  /** Essais accordés par l'enseignant (1 à 3), appliqués à chaque rendu de l'élève. */
  attempts?: number;
}

export interface ResultsDoc extends ResultsRow {
  /** Identifiant du devoir. */
  id: string;
}

export interface ChatLogDoc {
  /** Identifiant de la classe. */
  id: string;
  messages: ChatLog;
}

/** Compteurs de devoirs d'un élève (toutes classes confondues). */
export interface StudentStatsDoc {
  id: string;
  homeworkDone: number;
  homeworkTotal: number;
}

export interface NotificationDoc {
  id: string;
  studentId: string;
  text: string;
  detail: string;
  at: number;
}

export const tables = {
  classes: new DocTable<ClassRow>("classes", { teacher_id: (r) => r.teacherId }),
  homework: new DocTable<HomeworkDoc>("homework", { teacher_id: (r) => r.teacherId, class_id: (r) => r.classId }),
  corrections: new DocTable<CorrectionRow>("corrections", { teacher_id: (r) => r.teacherId, homework_id: (r) => r.homeworkId }),
  results: new DocTable<ResultsDoc>("results"),
  quizzes: new DocTable<QuizRow>("quizzes", { teacher_id: (r) => r.teacherId, class_id: (r) => r.classId }),
  chatLogs: new DocTable<ChatLogDoc>("chat_logs"),
  studentStats: new DocTable<StudentStatsDoc>("student_stats"),
  notifications: new DocTable<NotificationDoc>("notifications", { student_id: (r) => r.studentId }),
};

export const migrations: Migration[] = [
  {
    id: "001_init",
    sql: [
      docTableSql("classes", { teacher_id: "text NOT NULL" }),
      "CREATE INDEX classes_students ON classes USING gin ((data->'studentIds'));",
      docTableSql("homework", { teacher_id: "text NOT NULL", class_id: "text NOT NULL" }),
      "CREATE INDEX homework_audience ON homework USING gin ((data->'audienceIds'));",
      docTableSql("corrections", { teacher_id: "text NOT NULL", homework_id: "text NOT NULL" }),
      docTableSql("results"),
      docTableSql("quizzes", { teacher_id: "text NOT NULL", class_id: "text NOT NULL" }),
      docTableSql("chat_logs"),
      docTableSql("student_stats"),
      docTableSql("notifications", { student_id: "text NOT NULL" }),
      `CREATE TABLE submissions (
        homework_id text NOT NULL,
        student_id text NOT NULL,
        kind text NOT NULL CHECK (kind IN ('score', 'recording')),
        score real,
        duration_ms integer,
        detail jsonb,
        audio bytea,
        audio_type text,
        created_at bigint NOT NULL,
        PRIMARY KEY (homework_id, student_id)
      );`,
      ATTEMPTS_SQL,
      OUTBOX_SQL,
    ].join("\n"),
  },
  {
    id: "002_submission_attempts",
    sql: "ALTER TABLE submissions ADD COLUMN attempts smallint NOT NULL DEFAULT 1;",
  },
];

export const CLASSROOM_LOCK = 41_003;

/** Accès paresseux aux agrégats d'une requête, suivis par l'unité de travail. */
export class ClassroomState {
  readonly uow: UnitOfWork;

  constructor(uow: UnitOfWork) {
    this.uow = uow;
  }

  classesOf(teacherId: string) {
    return this.uow.load(tables.classes, { teacher_id: teacherId });
  }
  homeworkOf(teacherId: string) {
    return this.uow.load(tables.homework, { teacher_id: teacherId });
  }
  correctionsOf(teacherId: string) {
    return this.uow.load(tables.corrections, { teacher_id: teacherId });
  }
  quizzesOf(teacherId: string) {
    return this.uow.load(tables.quizzes, { teacher_id: teacherId });
  }
  results(homeworkId: string) {
    return this.uow.load(tables.results, { id: homeworkId });
  }
  chatLog(classId: string) {
    return this.uow.load(tables.chatLogs, { id: classId });
  }
  studentStats(ids: readonly string[]) {
    return this.uow.loadIn(tables.studentStats, "id", ids);
  }
  notifications(studentId: string) {
    return this.uow.load(tables.notifications, { student_id: studentId });
  }
  /** Classes (de tous les enseignants) qui comptent cet élève. */
  classesOfStudent(studentId: string) {
    return this.uow.loadByMember(tables.classes, "studentIds", studentId);
  }
  homeworkOfStudent(studentId: string) {
    return this.uow.loadByMember(tables.homework, "audienceIds", studentId);
  }
  quizzesOfClasses(classIds: readonly string[]) {
    return this.uow.loadIn(tables.quizzes, "class_id", classIds);
  }
  correctionsOfHomework(homeworkIds: readonly string[]) {
    return this.uow.loadIn(tables.corrections, "homework_id", homeworkIds);
  }
  quiz(quizId: string) {
    return this.uow.load(tables.quizzes, { id: quizId });
  }
  classById(classId: string) {
    return this.uow.load(tables.classes, { id: classId });
  }

  /** Ajoute (ou complète) les compteurs de devoirs des élèves. */
  async bumpStats(ids: readonly string[], change: { done?: number; total?: number }): Promise<void> {
    const rows = await this.studentStats(ids);
    for (const id of ids) {
      let row = rows.find((r) => r.id === id);
      if (!row) {
        row = { id, homeworkDone: 0, homeworkTotal: 0 };
        rows.push(row);
      }
      row.homeworkDone += change.done ?? 0;
      row.homeworkTotal += change.total ?? 0;
    }
  }
}
